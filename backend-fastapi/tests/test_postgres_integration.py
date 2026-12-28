import os
from datetime import date
from uuid import uuid4

import pytest
import pytest_asyncio
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.models import (
    AuditLog,
    Base,
    ClauseAnalysisSuggestion,
    Contract,
    ContractClause,
    ContractVersion,
    Organization,
    OrganizationMember,
    User,
)


@pytest_asyncio.fixture
async def postgres_session():
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("TEST_DATABASE_URL is not configured; PostgreSQL integration test skipped.")
    engine = create_async_engine(database_url, pool_pre_ping=True)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with factory() as session:
            yield session
    finally:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.drop_all)
        await engine.dispose()


@pytest.mark.asyncio
async def test_prisma_mapped_contract_records_round_trip(postgres_session):
    session = postgres_session
    user_id, organization_id = str(uuid4()), str(uuid4())
    contract_id, version_id = str(uuid4()), str(uuid4())
    clause_id, suggestion_id = str(uuid4()), str(uuid4())

    session.add_all([
        User(
            id=user_id,
            email=f"{user_id}@integration.test",
            password_hash="argon2-test-hash",
            full_name="Integration Reviewer",
        ),
        Organization(id=organization_id, name="Integration Workspace"),
    ])
    await session.flush()
    session.add_all([
        OrganizationMember(
            id=str(uuid4()), user_id=user_id, organization_id=organization_id,
            role="OWNER",
        ),
        Contract(
            id=contract_id, organization_id=organization_id,
            title="Integration Contract", status="DRAFT",
            expiry_date=date(2030, 1, 1), notice_period_days=30,
        ),
    ])
    await session.flush()
    session.add(ContractVersion(
        id=version_id, contract_id=contract_id, version=1,
        file_name="contract.pdf", storage_key="integration/contract.pdf",
        mime_type="application/pdf", processing_status="COMPLETED",
        extracted_text="Payment is due within thirty days.",
    ))
    await session.flush()
    session.add_all([
        ContractClause(
            id=clause_id, contract_version_id=version_id, sequence=1,
            text="Payment is due within thirty days.",
            start_offset=0, end_offset=37, category="PAYMENT",
            review_status="CONFIRMED", reviewed_by_user_id=user_id,
        ),
        ClauseAnalysisSuggestion(
            id=suggestion_id, contract_version_id=version_id, sequence=1,
            category="PAYMENT", matched_evidence="Payment is due",
            start_offset=0, end_offset=14, method_version="rules-v1",
            status="ACCEPTED",
        ),
        AuditLog(
            id=str(uuid4()), organization_id=organization_id,
            actor_user_id=user_id, action="INTEGRATION_TEST",
            entity_type="CONTRACT", entity_id=contract_id,
            metadata_json={"source": "postgres-integration"},
        ),
    ])
    await session.commit()

    result = await session.scalar(
        select(func.count()).select_from(ClauseAnalysisSuggestion).where(
            ClauseAnalysisSuggestion.contract_version_id == version_id
        )
    )
    assert result == 1
    stored_clause = await session.get(ContractClause, clause_id)
    assert stored_clause.review_status == "CONFIRMED"
    assert stored_clause.category == "PAYMENT"


@pytest.mark.asyncio
async def test_contract_api_persists_changes_and_audit_events(postgres_session):
    from httpx import ASGITransport, AsyncClient

    from app.auth import get_current_user
    from app.database import get_session
    from app.main import app

    session = postgres_session
    user_id, organization_id = str(uuid4()), str(uuid4())
    user = User(
        id=user_id,
        email=f"{user_id}@api-integration.test",
        password_hash="argon2-test-hash",
        full_name="API Integration Owner",
    )
    organization = Organization(id=organization_id, name="API Integration Workspace")
    session.add_all([user, organization])
    await session.flush()
    session.add(OrganizationMember(
        id=str(uuid4()), user_id=user_id, organization_id=organization_id,
        role="OWNER",
    ))
    await session.commit()

    async def override_session():
        yield session

    async def override_user():
        return user

    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_current_user] = override_user
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            created = await client.post(
                "/api/v1/contracts",
                json={
                    "title": "API Verified Agreement",
                    "counterparty": "Example Counterparty",
                    "expiryDate": "2031-06-30",
                    "noticePeriodDays": 45,
                },
            )
            assert created.status_code == 201, created.text
            contract_id = created.json()["id"]
            assert created.json()["expiryDate"] == "2031-06-30"

            updated = await client.patch(
                f"/api/v1/contracts/{contract_id}",
                json={"renewalDate": "2031-05-01"},
            )
            assert updated.status_code == 200, updated.text
            assert updated.json()["renewalDate"] == "2031-05-01"

            listed = await client.get("/api/v1/contracts")
            assert listed.status_code == 200, listed.text
            assert any(item["id"] == contract_id for item in listed.json())

            audit = await client.get("/api/v1/contracts/audit-logs")
            assert audit.status_code == 200, audit.text
            actions = {item["action"] for item in audit.json()}
            assert {"CONTRACT_CREATED", "CONTRACT_UPDATED"} <= actions
    finally:
        app.dependency_overrides.pop(get_session, None)
        app.dependency_overrides.pop(get_current_user, None)


@pytest.mark.asyncio
async def test_renewal_schedule_includes_overdue_and_excludes_archived(postgres_session):
    from datetime import timedelta
    from httpx import ASGITransport, AsyncClient

    from app.auth import get_current_user
    from app.database import get_session
    from app.main import app

    session = postgres_session
    user_id, organization_id = str(uuid4()), str(uuid4())
    user = User(
        id=user_id, email=f"{user_id}@renewal.test",
        password_hash="argon2-test-hash", full_name="Renewal Owner",
    )
    session.add_all([user, Organization(id=organization_id, name="Renewal Workspace")])
    await session.flush()
    session.add(OrganizationMember(
        id=str(uuid4()), user_id=user_id, organization_id=organization_id, role="OWNER",
    ))
    today = date.today()
    overdue_id, upcoming_id, archived_id = str(uuid4()), str(uuid4()), str(uuid4())
    session.add_all([
        Contract(
            id=overdue_id, organization_id=organization_id, title="Overdue Agreement",
            status="ACTIVE", expiry_date=today - timedelta(days=2),
        ),
        Contract(
            id=upcoming_id, organization_id=organization_id, title="Upcoming Agreement",
            status="ACTIVE", renewal_date=today + timedelta(days=20),
        ),
        Contract(
            id=archived_id, organization_id=organization_id, title="Archived Agreement",
            status="ARCHIVED", expiry_date=today + timedelta(days=5),
        ),
    ])
    await session.commit()

    async def override_session():
        yield session

    async def override_user():
        return user

    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_current_user] = override_user
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/api/v1/contracts/renewals/upcoming?days=30")
        assert response.status_code == 200, response.text
        results = response.json()
        result_ids = {item["id"] for item in results}
        assert result_ids == {overdue_id, upcoming_id}
        overdue = next(item for item in results if item["id"] == overdue_id)
        assert overdue["isOverdue"] is True
        assert overdue["daysUntilDeadline"] == -2
    finally:
        app.dependency_overrides.pop(get_session, None)
        app.dependency_overrides.pop(get_current_user, None)

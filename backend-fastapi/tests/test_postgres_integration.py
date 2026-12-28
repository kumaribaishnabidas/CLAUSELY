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

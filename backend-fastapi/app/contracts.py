import secrets
import re
from datetime import date, datetime, timezone
from uuid import uuid4
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import get_current_user
from app.database import get_session
from app.models import AuditLog, ClauseAnalysisSuggestion, Contract, ContractClause, ContractVersion, OrganizationMember, User

router = APIRouter(prefix="/api/v1/contracts", tags=["contracts"])
VALID_STATUSES = {"DRAFT", "PROCESSING", "READY_FOR_REVIEW", "ACTIVE", "ARCHIVED", "FAILED"}
EDIT_ROLES = {"OWNER", "ADMIN", "REVIEWER"}
ADMIN_ROLES = {"OWNER", "ADMIN"}

class ContractWrite(BaseModel):
    model_config = ConfigDict(alias_generator=lambda value: value.split("_")[0] + "".join(part.capitalize() for part in value.split("_")[1:]), populate_by_name=True, extra="forbid")
    title: str | None = Field(default=None, min_length=2, max_length=200)
    counterparty: str | None = Field(default=None, max_length=200)
    expiry_date: date | None = None
    renewal_date: date | None = None
    notice_period_days: int | None = Field(default=None, ge=0, le=3650)

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, value):
        if value is not None and not value.strip():
            raise ValueError("Title must not be blank.")
        return value

    @field_validator("counterparty")
    @classmethod
    def normalize_counterparty(cls, value):
        return value.strip() if value and value.strip() else None

async def _organization_id(user_id: str, requested_id: str | None, session: AsyncSession) -> str:
    if requested_id and requested_id.strip():
        membership = await session.scalar(select(OrganizationMember).where(
            OrganizationMember.user_id == user_id,
            OrganizationMember.organization_id == requested_id.strip(),
        ))
        if membership is None:
            raise HTTPException(status_code=404, detail="Organization was not found for this account.")
        return membership.organization_id
    memberships = (await session.scalars(
        select(OrganizationMember).where(OrganizationMember.user_id == user_id)
        .order_by(OrganizationMember.created_at.asc()).limit(2)
    )).all()
    if not memberships:
        raise HTTPException(status_code=404, detail="No organization is associated with this account.")
    if len(memberships) > 1:
        raise HTTPException(status_code=400, detail="Select an organization using the X-Organization-Id header.")
    return memberships[0].organization_id

async def _membership(user_id: str, organization_id: str, session: AsyncSession) -> OrganizationMember:
    membership = await session.scalar(select(OrganizationMember).where(
        OrganizationMember.user_id == user_id,
        OrganizationMember.organization_id == organization_id,
    ))
    if membership is None:
        raise HTTPException(status_code=404, detail="Organization was not found for this account.")
    return membership

def _contract_json(contract: Contract) -> dict:
    return {
        "id": contract.id,
        "organizationId": contract.organization_id,
        "title": contract.title,
        "counterparty": contract.counterparty,
        "expiryDate": contract.expiry_date,
        "renewalDate": contract.renewal_date,
        "noticePeriodDays": contract.notice_period_days,
        "status": contract.status,
        "createdAt": contract.created_at,
        "updatedAt": contract.updated_at,
    }

@router.get("")
async def list_contracts(
    status: str | None = Query(default=None),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    if status and status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="The supplied contract status is invalid.")
    selected_organization = await _organization_id(user.id, organization_id, session)
    statement = select(Contract).where(Contract.organization_id == selected_organization).options(
        selectinload(Contract.versions)
    ).order_by(Contract.updated_at.desc())
    if status:
        statement = statement.where(Contract.status == status)
    contracts = (await session.scalars(statement)).all()
    return [{
        **_contract_json(contract),
        "versions": [{
            "id": version.id, "version": version.version, "fileName": version.file_name,
            "mimeType": version.mime_type, "checksum": version.checksum,
            "processingStatus": version.processing_status, "processedAt": version.processed_at,
            "createdAt": version.created_at,
        } for version in contract.versions[:1]],
    } for contract in contracts]

@router.post("", status_code=201)
async def create_contract(
    body: ContractWrite,
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    if body.title is None:
        raise HTTPException(status_code=422, detail="A contract title is required.")
    selected_organization = await _organization_id(user.id, organization_id, session)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    contract = Contract(
        id=secrets.token_urlsafe(18), organization_id=selected_organization,
        title=body.title.strip(), counterparty=body.counterparty,
        expiry_date=body.expiry_date, renewal_date=body.renewal_date,
        notice_period_days=body.notice_period_days, status="DRAFT", updated_at=now,
    )
    session.add_all([contract, AuditLog(
        id=str(uuid4()), organization_id=selected_organization, actor_user_id=user.id,
        action="CONTRACT_CREATED", entity_type="CONTRACT", entity_id=contract.id,
    )])
    await session.commit()
    await session.refresh(contract)
    return _contract_json(contract)

@router.patch("/{contract_id}")
async def update_contract(
    contract_id: str,
    body: ContractWrite,
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    changes = body.model_fields_set
    if not changes:
        raise HTTPException(status_code=400, detail="At least one contract field must be supplied.")
    if "title" in changes and body.title is None:
        raise HTTPException(status_code=422, detail="Contract title cannot be null.")
    selected_organization = await _organization_id(user.id, organization_id, session)
    membership = await _membership(user.id, selected_organization, session)
    if membership.role not in EDIT_ROLES:
        raise HTTPException(status_code=404, detail="Contract was not found for this account.")
    contract = await session.scalar(select(Contract).where(
        Contract.id == contract_id, Contract.organization_id == selected_organization
    ))
    if contract is None:
        raise HTTPException(status_code=404, detail="Contract was not found.")
    for field in changes:
        value = getattr(body, field)
        setattr(contract, field, value.strip() if field == "title" else value)
    contract.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    session.add(AuditLog(
        id=str(uuid4()), organization_id=selected_organization, actor_user_id=user.id,
        action="CONTRACT_UPDATED", entity_type="CONTRACT", entity_id=contract.id,
        metadata_json={"changedFields": [
            {"expiry_date": "expiryDate", "renewal_date": "renewalDate",
             "notice_period_days": "noticePeriodDays"}.get(field, field)
            for field in sorted(changes)
        ]},
    ))
    await session.commit()
    await session.refresh(contract)
    return _contract_json(contract)

@router.post("/{contract_id}/archive")
async def archive_contract(
    contract_id: str,
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    membership = await _membership(user.id, selected_organization, session)
    if membership.role not in ADMIN_ROLES:
        raise HTTPException(status_code=404, detail="Contract was not found for this account.")
    contract = await session.scalar(select(Contract).where(
        Contract.id == contract_id, Contract.organization_id == selected_organization
    ))
    if contract is None:
        raise HTTPException(status_code=404, detail="Contract was not found.")
    if contract.status == "ARCHIVED":
        return {"id": contract.id, "status": "ARCHIVED"}
    contract.status = "ARCHIVED"
    contract.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    session.add(AuditLog(
        id=str(uuid4()), organization_id=selected_organization, actor_user_id=user.id,
        action="CONTRACT_ARCHIVED", entity_type="CONTRACT", entity_id=contract.id,
    ))
    await session.commit()
    await session.refresh(contract)
    return {"id": contract.id, "title": contract.title, "status": contract.status, "updatedAt": contract.updated_at}

@router.get("/audit-logs")
async def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=100),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    membership = await _membership(user.id, selected_organization, session)
    if membership.role not in ADMIN_ROLES:
        raise HTTPException(status_code=404, detail="Audit history was not found for this account.")
    entries = (await session.scalars(
        select(AuditLog).where(AuditLog.organization_id == selected_organization)
        .order_by(AuditLog.created_at.desc()).limit(limit)
    )).all()
    return [{
        "id": item.id, "actorUserId": item.actor_user_id, "action": item.action,
        "entityType": item.entity_type, "entityId": item.entity_id,
        "metadata": item.metadata_json, "createdAt": item.created_at,
    } for item in entries]


@router.get("/{contract_id}/versions")
async def list_contract_versions(
    contract_id: str,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    contract = await session.scalar(select(Contract).where(
        Contract.id == contract_id,
        Contract.organization_id == selected_organization,
    ))
    if contract is None:
        raise HTTPException(status_code=404, detail="Contract was not found.")
    versions = (await session.scalars(
        select(ContractVersion)
        .where(ContractVersion.contract_id == contract.id)
        .order_by(ContractVersion.version.desc())
        .offset(offset).limit(limit)
    )).all()
    return [{
        "id": item.id, "contractId": item.contract_id, "version": item.version,
        "fileName": item.file_name, "mimeType": item.mime_type, "checksum": item.checksum,
        "processingStatus": item.processing_status, "processingError": item.processing_error,
        "processedAt": item.processed_at, "createdAt": item.created_at,
    } for item in versions]


@router.get("/{contract_id}/versions/{version_id}/text")
async def get_contract_version_text(
    contract_id: str,
    version_id: str,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=5000, ge=1, le=20000),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    version = await session.scalar(
        select(ContractVersion).join(Contract, Contract.id == ContractVersion.contract_id).where(
            Contract.id == contract_id,
            Contract.organization_id == selected_organization,
            ContractVersion.id == version_id,
        )
    )
    if version is None:
        raise HTTPException(status_code=404, detail="Contract version was not found.")
    if version.processing_status != "COMPLETED" or version.extracted_text is None:
        raise HTTPException(status_code=409, detail="Extracted text is not available for this version.")
    total = len(version.extracted_text)
    return {
        "contractId": contract_id,
        "versionId": version.id,
        "offset": offset,
        "limit": limit,
        "totalCharacters": total,
        "text": version.extracted_text[offset:offset + limit],
        "hasMore": offset + limit < total,
    }


CLAUSE_CATEGORIES = {
    "PAYMENT", "TERMINATION", "CONFIDENTIALITY", "LIABILITY",
    "INDEMNIFICATION", "INTELLECTUAL_PROPERTY", "DATA_PROTECTION",
    "GOVERNING_LAW", "RENEWAL", "GENERAL",
}


def _segment_paragraphs(source: str) -> list[dict]:
    segments = []
    for match in re.finditer(r"\S[\s\S]*?(?=\r?\n[ \t]*\r?\n|$)", source):
        start = match.start()
        end = match.end()
        while end > start and source[end - 1].isspace():
            end -= 1
        if end > start:
            segments.append({
                "sequence": len(segments) + 1,
                "text": source[start:end],
                "start_offset": len(source[:start].encode("utf-16-le")) // 2,
                "end_offset": len(source[:end].encode("utf-16-le")) // 2,
            })
    return segments


@router.get("/{contract_id}/versions/{version_id}/clauses")
async def list_version_clauses(
    contract_id: str,
    version_id: str,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    version = await session.scalar(
        select(ContractVersion)
        .join(Contract, Contract.id == ContractVersion.contract_id)
        .where(
            Contract.id == contract_id,
            Contract.organization_id == selected_organization,
            ContractVersion.id == version_id,
        )
    )
    if version is None:
        raise HTTPException(status_code=404, detail="Contract version was not found.")

    existing_count = await session.scalar(
        select(func.count()).select_from(ContractClause).where(
            ContractClause.contract_version_id == version.id
        )
    )
    if not existing_count and version.processing_status == "COMPLETED" and version.extracted_text:
        segments = _segment_paragraphs(version.extracted_text)
        if segments:
            session.add_all([
                ContractClause(
                    id=str(uuid4()), contract_version_id=version.id,
                    sequence=item["sequence"], text=item["text"],
                    start_offset=item["start_offset"], end_offset=item["end_offset"],
                )
                for item in segments
            ])
            try:
                await session.commit()
            except IntegrityError:
                await session.rollback()

    total = await session.scalar(
        select(func.count()).select_from(ContractClause).where(
            ContractClause.contract_version_id == version.id
        )
    ) or 0
    clauses = (await session.scalars(
        select(ContractClause)
        .where(ContractClause.contract_version_id == version.id)
        .order_by(ContractClause.sequence.asc())
        .offset(offset).limit(limit)
    )).all()
    return {
        "versionId": version.id,
        "processingStatus": version.processing_status,
        "clauses": [{
            "id": item.id, "sequence": item.sequence, "text": item.text,
            "startOffset": item.start_offset, "endOffset": item.end_offset,
            "category": item.category, "reviewStatus": item.review_status,
            "reviewedByUserId": item.reviewed_by_user_id,
            "reviewedAt": item.reviewed_at, "createdAt": item.created_at,
            "updatedAt": item.updated_at,
        } for item in clauses],
        "total": total, "offset": offset, "limit": limit,
        "nextOffset": offset + len(clauses) if offset + len(clauses) < total else None,
    }


@router.patch("/{contract_id}/versions/{version_id}/clauses/{clause_id}/review")
async def review_contract_clause(
    contract_id: str,
    version_id: str,
    clause_id: str,
    body: dict,
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    category = body.get("category")
    review_status = body.get("reviewStatus")
    if set(body) != {"category", "reviewStatus"} or not isinstance(category, str) or not isinstance(review_status, str) or category not in CLAUSE_CATEGORIES or review_status not in {"CONFIRMED", "REJECTED"}:
        raise HTTPException(status_code=422, detail="A valid category and reviewStatus are required.")
    selected_organization = await _organization_id(user.id, organization_id, session)
    membership = await _membership(user.id, selected_organization, session)
    if membership.role not in EDIT_ROLES:
        raise HTTPException(status_code=404, detail="Contract was not found for this account.")
    clause = await session.scalar(
        select(ContractClause)
        .join(ContractVersion, ContractVersion.id == ContractClause.contract_version_id)
        .join(Contract, Contract.id == ContractVersion.contract_id)
        .where(
            Contract.id == contract_id,
            Contract.organization_id == selected_organization,
            ContractVersion.id == version_id,
            ContractClause.id == clause_id,
        )
    )
    if clause is None:
        raise HTTPException(status_code=404, detail="Clause was not found.")
    clause.category = category
    clause.review_status = review_status
    clause.reviewed_by_user_id = user.id
    clause.reviewed_at = datetime.now(timezone.utc).replace(tzinfo=None)
    clause.updated_at = clause.reviewed_at
    session.add(AuditLog(
        id=str(uuid4()), organization_id=selected_organization, actor_user_id=user.id,
        action="CONTRACT_CLAUSE_REVIEWED", entity_type="CONTRACT_CLAUSE",
        entity_id=clause.id,
        metadata_json={"category": category, "reviewStatus": review_status,
                       "contractId": contract_id, "contractVersionId": version_id},
    ))
    await session.commit()
    await session.refresh(clause)
    return {
        "id": clause.id, "sequence": clause.sequence, "text": clause.text,
        "startOffset": clause.start_offset, "endOffset": clause.end_offset,
        "category": clause.category, "reviewStatus": clause.review_status,
        "reviewedByUserId": clause.reviewed_by_user_id,
        "reviewedAt": clause.reviewed_at, "createdAt": clause.created_at,
        "updatedAt": clause.updated_at,
    }



class ClauseSuggestionDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["ACCEPTED", "REJECTED"]


def _suggestion_json(item: ClauseAnalysisSuggestion) -> dict:
    return {
        "id": item.id,
        "contractVersionId": item.contract_version_id,
        "sequence": item.sequence,
        "category": item.category,
        "matchedEvidence": item.matched_evidence,
        "startOffset": item.start_offset,
        "endOffset": item.end_offset,
        "methodVersion": item.method_version,
        "status": item.status,
        "createdAt": item.created_at,
        "updatedAt": item.updated_at,
    }


@router.get("/{contract_id}/versions/{version_id}/suggestions")
async def list_clause_suggestions(
    contract_id: str,
    version_id: str,
    status: Literal["PENDING", "ACCEPTED", "REJECTED"] | None = Query(default=None),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    version = await session.scalar(
        select(ContractVersion)
        .join(Contract, Contract.id == ContractVersion.contract_id)
        .where(
            Contract.id == contract_id,
            Contract.organization_id == selected_organization,
            ContractVersion.id == version_id,
        )
    )
    if version is None:
        raise HTTPException(status_code=404, detail="Contract version was not found.")
    statement = select(ClauseAnalysisSuggestion).where(
        ClauseAnalysisSuggestion.contract_version_id == version.id
    )
    if status is not None:
        statement = statement.where(ClauseAnalysisSuggestion.status == status)
    suggestions = (await session.scalars(
        statement.order_by(
            ClauseAnalysisSuggestion.sequence.asc(),
            ClauseAnalysisSuggestion.category.asc(),
        )
    )).all()
    return [_suggestion_json(item) for item in suggestions]


@router.patch(
    "/{contract_id}/versions/{version_id}/suggestions/{suggestion_id}/decision"
)
async def decide_clause_suggestion(
    contract_id: str,
    version_id: str,
    suggestion_id: str,
    body: ClauseSuggestionDecision,
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    selected_organization = await _organization_id(user.id, organization_id, session)
    membership = await _membership(user.id, selected_organization, session)
    if membership.role not in EDIT_ROLES:
        raise HTTPException(status_code=404, detail="Contract was not found for this account.")
    version = await session.scalar(
        select(ContractVersion)
        .join(Contract, Contract.id == ContractVersion.contract_id)
        .where(
            Contract.id == contract_id,
            Contract.organization_id == selected_organization,
            ContractVersion.id == version_id,
        )
    )
    if version is None:
        raise HTTPException(status_code=404, detail="Contract version was not found.")
    suggestion = await session.scalar(
        select(ClauseAnalysisSuggestion).where(
            ClauseAnalysisSuggestion.id == suggestion_id,
            ClauseAnalysisSuggestion.contract_version_id == version.id,
        )
    )
    if suggestion is None:
        raise HTTPException(status_code=404, detail="Clause suggestion was not found.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    suggestion.status = body.status
    suggestion.updated_at = now
    if body.status == "ACCEPTED":
        clause = await session.scalar(
            select(ContractClause).where(
                ContractClause.contract_version_id == version.id,
                ContractClause.sequence == suggestion.sequence,
            )
        )
        if clause is not None:
            clause.category = suggestion.category
            clause.review_status = "CONFIRMED"
            clause.reviewed_by_user_id = user.id
            clause.reviewed_at = now
            clause.updated_at = now
    session.add(AuditLog(
        id=str(uuid4()),
        organization_id=selected_organization,
        actor_user_id=user.id,
        action="CONTRACT_CLAUSE_SUGGESTION_DECIDED",
        entity_type="CLAUSE_ANALYSIS_SUGGESTION",
        entity_id=suggestion.id,
        metadata_json={
            "status": body.status,
            "category": suggestion.category,
            "contractId": contract_id,
            "contractVersionId": version.id,
        },
    ))
    await session.commit()
    await session.refresh(suggestion)
    return _suggestion_json(suggestion)


@router.get("/renewals/upcoming")
async def list_upcoming_renewals(
    days: int = Query(default=90, ge=1, le=3650),
    organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    """Return organization-scoped contract deadlines, including overdue items."""
    selected_organization = await _organization_id(user.id, organization_id, session)
    today = date.today()
    cutoff = today.fromordinal(today.toordinal() + days)
    deadline = func.coalesce(Contract.renewal_date, Contract.expiry_date)
    contracts = (await session.scalars(
        select(Contract)
        .where(
            Contract.organization_id == selected_organization,
            Contract.status != "ARCHIVED",
            deadline.is_not(None),
            deadline <= cutoff,
        )
        .order_by(deadline.asc(), Contract.title.asc())
        .limit(200)
    )).all()
    return [{
        **_contract_json(contract),
        "deadlineDate": contract.renewal_date or contract.expiry_date,
        "daysUntilDeadline": ((contract.renewal_date or contract.expiry_date) - today).days,
        "isOverdue": (contract.renewal_date or contract.expiry_date) < today,
    } for contract in contracts]

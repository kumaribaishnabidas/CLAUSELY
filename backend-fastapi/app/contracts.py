from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import get_current_user
from app.database import get_session
from app.models import Contract, OrganizationMember, User

router = APIRouter(prefix="/api/v1/contracts", tags=["contracts"])
VALID_STATUSES = {"DRAFT", "PROCESSING", "READY_FOR_REVIEW", "ACTIVE", "ARCHIVED", "FAILED"}

async def _organization_id(
    user_id: str,
    requested_id: str | None,
    session: AsyncSession,
) -> str:
    if requested_id and requested_id.strip():
        membership = await session.scalar(
            select(OrganizationMember).where(
                OrganizationMember.user_id == user_id,
                OrganizationMember.organization_id == requested_id.strip(),
            )
        )
        if membership is None:
            raise HTTPException(status_code=404, detail="Organization was not found for this account.")
        return membership.organization_id

    memberships = (await session.scalars(
        select(OrganizationMember)
        .where(OrganizationMember.user_id == user_id)
        .order_by(OrganizationMember.created_at.asc())
        .limit(2)
    )).all()
    if not memberships:
        raise HTTPException(status_code=404, detail="No organization is associated with this account.")
    if len(memberships) > 1:
        raise HTTPException(status_code=400, detail="Select an organization using the X-Organization-Id header.")
    return memberships[0].organization_id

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
    statement = (
        select(Contract)
        .where(Contract.organization_id == selected_organization)
        .options(selectinload(Contract.versions))
        .order_by(Contract.updated_at.desc())
    )
    if status:
        statement = statement.where(Contract.status == status)
    contracts = (await session.scalars(statement)).all()
    return [{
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
        "versions": [{
            "id": version.id,
            "version": version.version,
            "fileName": version.file_name,
            "mimeType": version.mime_type,
            "checksum": version.checksum,
            "processingStatus": version.processing_status,
            "processedAt": version.processed_at,
            "createdAt": version.created_at,
        } for version in contract.versions[:1]],
    } for contract in contracts]

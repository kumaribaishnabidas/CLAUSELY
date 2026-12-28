from datetime import date, datetime
from sqlalchemy import Date, DateTime, Enum as SAEnum, ForeignKey, Index, JSON, String, Text, func
from sqlalchemy.orm import relationship, DeclarativeBase, Mapped, mapped_column

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = "User"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    email: Mapped[str] = mapped_column(String, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column("passwordHash", String)
    full_name: Mapped[str] = mapped_column("fullName", String)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())

class Organization(Base):
    __tablename__ = "Organization"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())

class OrganizationMember(Base):
    __tablename__ = "OrganizationMember"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("User.id", ondelete="CASCADE"))
    organization_id: Mapped[str] = mapped_column("organizationId", ForeignKey("Organization.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(
        SAEnum("OWNER", "ADMIN", "MEMBER", "REVIEWER", name="OrganizationRole"),
        default="MEMBER",
    )
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    __table_args__ = (
        Index("OrganizationMember_userId_organizationId_key", "userId", "organizationId", unique=True),
        Index("OrganizationMember_organizationId_role_idx", "organizationId", "role"),
    )

class RefreshSession(Base):
    __tablename__ = "RefreshSession"
    __table_args__ = (Index("RefreshSession_userId_expiresAt_idx", "userId", "expiresAt"),)
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("User.id", ondelete="CASCADE"))
    token_hash: Mapped[str] = mapped_column("tokenHash", String, unique=True)
    expires_at: Mapped[datetime] = mapped_column("expiresAt", DateTime)
    revoked_at: Mapped[datetime | None] = mapped_column("revokedAt", DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())

class Contract(Base):
    __tablename__ = "Contract"
    __table_args__ = (
        Index("Contract_organizationId_status_idx", "organizationId", "status"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    organization_id: Mapped[str] = mapped_column("organizationId", ForeignKey("Organization.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String)
    counterparty: Mapped[str | None] = mapped_column(String, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column("expiryDate", Date, nullable=True)
    renewal_date: Mapped[date | None] = mapped_column("renewalDate", Date, nullable=True)
    notice_period_days: Mapped[int | None] = mapped_column("noticePeriodDays", nullable=True)
    status: Mapped[str] = mapped_column(SAEnum("DRAFT", "PROCESSING", "READY_FOR_REVIEW", "ACTIVE", "ARCHIVED", "FAILED", name="ContractStatus"), default="DRAFT")
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())
    versions: Mapped[list["ContractVersion"]] = relationship(back_populates="contract", order_by="ContractVersion.version.desc()")

class ContractVersion(Base):
    __tablename__ = "ContractVersion"
    __table_args__ = (
        Index("ContractVersion_contractId_version_key", "contractId", "version", unique=True),
        Index("ContractVersion_contractId_createdAt_idx", "contractId", "createdAt"),
        Index("ContractVersion_processingStatus_createdAt_idx", "processingStatus", "createdAt"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    contract_id: Mapped[str] = mapped_column("contractId", ForeignKey("Contract.id", ondelete="CASCADE"))
    version: Mapped[int] = mapped_column()
    file_name: Mapped[str] = mapped_column("fileName", String)
    storage_key: Mapped[str] = mapped_column("storageKey", String)
    mime_type: Mapped[str] = mapped_column("mimeType", String)
    checksum: Mapped[str | None] = mapped_column(String, nullable=True)
    extracted_text: Mapped[str | None] = mapped_column("extractedText", Text, nullable=True)
    processing_error: Mapped[str | None] = mapped_column("processingError", Text, nullable=True)
    processing_status: Mapped[str] = mapped_column("processingStatus", SAEnum("PENDING", "PROCESSING", "COMPLETED", "FAILED", name="DocumentProcessingStatus"), default="PENDING")
    processed_at: Mapped[datetime | None] = mapped_column("processedAt", DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    contract: Mapped[Contract] = relationship(back_populates="versions")

class AuditLog(Base):
    __tablename__ = "AuditLog"
    __table_args__ = (
        Index("AuditLog_organizationId_createdAt_idx", "organizationId", "createdAt"),
        Index("AuditLog_entityType_entityId_createdAt_idx", "entityType", "entityId", "createdAt"),
        Index("AuditLog_actorUserId_createdAt_idx", "actorUserId", "createdAt"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    organization_id: Mapped[str] = mapped_column("organizationId", String)
    actor_user_id: Mapped[str] = mapped_column("actorUserId", String)
    action: Mapped[str] = mapped_column(String)
    entity_type: Mapped[str] = mapped_column("entityType", String)
    entity_id: Mapped[str] = mapped_column("entityId", String)
    metadata_json: Mapped[dict | None] = mapped_column("metadata", JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())


class ContractClause(Base):
    __tablename__ = "ContractClause"
    __table_args__ = (
        Index("ContractClause_contractVersionId_sequence_key", "contractVersionId", "sequence", unique=True),
        Index("ContractClause_contractVersionId_startOffset_idx", "contractVersionId", "startOffset"),
        Index("ContractClause_category_idx", "category"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    contract_version_id: Mapped[str] = mapped_column("contractVersionId", ForeignKey("ContractVersion.id", ondelete="CASCADE"))
    sequence: Mapped[int] = mapped_column()
    text: Mapped[str] = mapped_column(Text)
    start_offset: Mapped[int] = mapped_column("startOffset")
    end_offset: Mapped[int] = mapped_column("endOffset")
    category: Mapped[str] = mapped_column(String, default="UNCLASSIFIED")
    review_status: Mapped[str] = mapped_column("reviewStatus", SAEnum("PENDING", "CONFIRMED", "REJECTED", name="ClauseReviewStatus"), default="PENDING")
    reviewed_by_user_id: Mapped[str | None] = mapped_column("reviewedByUserId", String, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column("reviewedAt", DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())


class ClauseAnalysisSuggestion(Base):
    __tablename__ = "ClauseAnalysisSuggestion"
    __table_args__ = (
        Index(
            "ClauseAnalysisSuggestion_contractVersionId_sequence_category_ke",
            "contractVersionId", "sequence", "category", unique=True,
        ),
        Index(
            "ClauseAnalysisSuggestion_contractVersionId_status_idx",
            "contractVersionId", "status",
        ),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    contract_version_id: Mapped[str] = mapped_column(
        "contractVersionId",
        ForeignKey("ContractVersion.id", ondelete="CASCADE"),
    )
    sequence: Mapped[int] = mapped_column()
    category: Mapped[str] = mapped_column(String)
    matched_evidence: Mapped[str] = mapped_column("matchedEvidence", Text)
    start_offset: Mapped[int] = mapped_column("startOffset")
    end_offset: Mapped[int] = mapped_column("endOffset")
    method_version: Mapped[str] = mapped_column("methodVersion", String)
    status: Mapped[str] = mapped_column(
        SAEnum("PENDING", "ACCEPTED", "REJECTED", name="ClauseSuggestionStatus"),
        default="PENDING",
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", DateTime, server_default=func.now()
    )

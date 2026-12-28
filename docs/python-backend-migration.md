# Python backend migration

## Target runtime

Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. Web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Implemented FastAPI surface

- GET /api/v1/health
- POST /api/v1/auth/register, /login, /refresh, /logout
- GET /api/v1/contracts: authenticated, organization-scoped listing with latest version summary.
- POST /api/v1/contracts: create DRAFT contract and audit in one transaction.
- PATCH /api/v1/contracts/{contract_id}: update contract metadata for OWNER, ADMIN, or REVIEWER; audit changed fields transactionally.
- POST /api/v1/contracts/{contract_id}/archive: OWNER/ADMIN only, idempotent, retains versions, and records CONTRACT_ARCHIVED once.
- GET /api/v1/contracts/audit-logs: OWNER/ADMIN only, newest-first, limit 1–100.
- GET /api/v1/contracts/{contract_id}/versions: organization-scoped version listing, newest version first, offset/limit pagination.
- GET /api/v1/contracts/{contract_id}/versions/{version_id}/text: organization-scoped extracted-text retrieval with bounded character offset/limit and processing-state checks.
- GET /api/v1/contracts/{contract_id}/versions/{version_id}/clauses: offset/limit pagination (maximum 500), stable UTF-16 source offsets, and idempotent initial paragraph segmentation.
- PATCH /api/v1/contracts/{contract_id}/versions/{version_id}/clauses/{clause_id}/review: role-gated category and review decision with an audit record in the same transaction.
- GET /api/v1/contracts/{contract_id}/versions/{version_id}/suggestions: organization-scoped suggestion listing, ordered by clause sequence and category, with an optional PENDING/ACCEPTED/REJECTED filter.
- PATCH /api/v1/contracts/{contract_id}/versions/{version_id}/suggestions/{suggestion_id}/decision: OWNER/ADMIN/REVIEWER decision; accepting a suggestion confirms the matching clause category and records the decision audit event in the same database transaction.

Organization selection uses X-Organization-Id when a user belongs to multiple workspaces. The Python service maps existing Prisma tables, including ClauseAnalysisSuggestion and its unique (contractVersionId, sequence, category) constraint. PDF upload, extraction processing, clause suggestion generation, and renewal schedule operations remain on NestJS. Python exposes the existing suggestions for review and decision; it does not independently generate suggestions or invoke an AI provider. Clause paragraph segmentation is materialized idempotently from completed extracted text on first clause-list access; human review is restricted to OWNER, ADMIN, and REVIEWER roles. The Python version/text endpoints read existing mapped ContractVersion records; they do not perform file upload or extraction.

## PostgreSQL integration testing

The PostgreSQL suite also exercises the FastAPI contract HTTP surface using persisted test identities: create a contract, update renewal metadata, list the contract, and verify creation/update audit events. This covers API-to-database behavior and not only direct ORM inserts.


PostgreSQL integration coverage now runs in CI against an isolated PostgreSQL 16 service database. The integration test creates the mapped schema, writes a workspace, contract, version, clause, suggestion, and audit record, then verifies persisted clause-review data. This validates the SQLAlchemy metadata and transaction round-trip in a clean database; it is not yet a comparison against a restored production database or a proof that all legacy migrations are compatible.

## Migration safeguards

NestJS remains active until feature parity, PostgreSQL integration tests, schema verification, and deployment checks are complete. No production migration or deployment is performed. Use reversible migrations and verified backups before any database change.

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

Organization selection uses X-Organization-Id when a user belongs to multiple workspaces. The Python service maps existing Prisma tables. Upload, extraction, clause review, suggestions, and renewal operations remain on NestJS.

## Migration safeguards

NestJS remains active until feature parity, PostgreSQL integration tests, schema verification, and deployment checks are complete. No production migration or deployment is performed. Use reversible migrations and verified backups before any database change.

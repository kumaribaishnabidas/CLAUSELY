# Python backend migration

## Target runtime

The target backend is Python 3.12 with FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. The web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Migration status

The FastAPI service is an incremental implementation alongside the existing NestJS service. NestJS remains the active feature-complete API and must not be removed until equivalent behavior, database integration tests, and deployment checks are complete.

## Implemented FastAPI surface

- GET /api/v1/health
- POST /api/v1/auth/register
- POST /api/v1/auth/login
- POST /api/v1/auth/refresh
- POST /api/v1/auth/logout
- GET /api/v1/contracts with bearer authentication, organization membership validation, optional status filtering, and latest version summary.
- POST /api/v1/contracts creates a DRAFT contract in the selected organization and records CONTRACT_CREATED in the same database transaction.
- PATCH /api/v1/contracts/{contract_id} updates contract metadata for OWNER, ADMIN, or REVIEWER memberships and records changed field names in a transactional CONTRACT_UPDATED audit entry.

Contract creation and updates preserve the existing camelCase request/response contract. Dates use ISO calendar dates and noticePeriodDays is limited to 0–3650. Organization selection uses X-Organization-Id when the account has multiple memberships.

The Python models map the existing Prisma-created User, Organization, OrganizationMember, RefreshSession, Contract, ContractVersion, and AuditLog tables. Document upload, extraction, clause analysis/review, archive, and renewal schedule operations still run through NestJS.

## Migration sequence

1. Establish the Python service, configuration, health checks, linting, and tests.
2. Port SQLAlchemy models and Alembic migrations; verify schema compatibility against PostgreSQL.
3. Complete contract lifecycle, audit, upload, extraction, clause review, and renewal APIs.
4. Run API contract and integration tests against PostgreSQL and Redis.
5. Point web and mobile clients to FastAPI only after feature parity and end-to-end verification.
6. Remove NestJS/Prisma only after parity and deployment verification.

## Data safety

No production database migration or deployment is performed by this repository scaffold. Do not run destructive schema changes during migration. Existing data must be backed up and validated against a reversible migration plan.

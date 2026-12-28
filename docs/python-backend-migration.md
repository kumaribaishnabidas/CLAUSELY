# Python backend migration

## Target runtime

The target backend is Python 3.12 with FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, Redis, JWT and Argon2. The web and mobile clients remain Next.js 15 / React 19 / TypeScript and React Native / Expo SDK 51.

## Migration status

The FastAPI service currently provides the application entry point, versioned health endpoint, typed settings, async SQLAlchemy engine/session factory, and an isolated Pytest/ruff CI workflow.

The existing NestJS service remains the active feature-complete API during migration. It must not be removed or silently replaced until the FastAPI implementation has equivalent tested behavior for authentication and refresh-session revocation, organization membership and roles, contract CRUD and archive, audit logs, PDF upload and extraction, versioning, clause segmentation and review, AI-assisted suggestions, and renewal tracking.

## Implemented FastAPI surface

The initial Python service now includes:

- GET /api/v1/health
- POST /api/v1/auth/register
- POST /api/v1/auth/login
- POST /api/v1/auth/refresh
- POST /api/v1/auth/logout
- GET /api/v1/contracts with bearer authentication, organization membership validation, optional status filtering, and the latest version summary.

The contract listing uses SQLAlchemy mappings for the existing Prisma-created User, Organization, OrganizationMember, RefreshSession, Contract, and ContractVersion tables. It is an initial read-path port; contract creation, editing, document upload and the processing pipeline still run through the NestJS service.

## Migration sequence

1. Establish Python service, configuration, health checks, linting, and tests.
2. Port SQLAlchemy models and Alembic migrations; verify schema compatibility against PostgreSQL.
3. Port authentication, JWT rotation, Argon2 password hashing, and authorization.
4. Port contract, version, audit, upload, extraction-worker, clause-review, and renewal APIs.
5. Port the document worker and storage adapter with equivalent retry and failure semantics.
6. Run API contract tests and integration tests against PostgreSQL and Redis.
7. Point the web client to the FastAPI API and verify end-to-end workflows.
8. Only after parity and deployment verification, remove the NestJS/Prisma implementation.

## Data safety

Do not run destructive schema changes during the code migration. Existing production data, if any, must be backed up and tested against a reversible migration plan. No production database migration or deployment is performed by this repository scaffold.

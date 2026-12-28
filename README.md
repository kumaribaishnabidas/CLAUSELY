# CLAUSELY

CLAUSELY is a contract intelligence platform. It helps teams organize agreements, understand important clauses, track obligations and dates, compare contract versions, and review potential risks with traceable evidence.

## Project status

The target architecture uses a Python 3.12 / FastAPI modular monolith with PostgreSQL 16, SQLAlchemy 2, Alembic, and Redis. A FastAPI migration foundation is now in `backend-fastapi/`. The existing NestJS service remains active while domain features are ported and verified; it will only be retired after API and data-model parity is demonstrated.

## Architecture

- **Web:** Next.js + TypeScript
- **Mobile:** React Native + Expo
- **Backend:** NestJS + TypeScript (modular monolith)
- **Database:** PostgreSQL + Prisma
- **Background work:** Redis + BullMQ
- **Documents:** private S3-compatible object storage
- **API:** REST under `/api/v1`, documented with OpenAPI
- **Testing:** Jest, Supertest, Playwright
- **Delivery:** Docker Compose and GitHub Actions

The backend and asynchronous worker will remain independently deployable processes within one codebase. We are deliberately avoiding microservices until scale and operational needs justify them.

## Contract processing principles

1. Preserve uploaded originals and treat each contract version as immutable.
2. Keep extracted text, clauses, obligations, dates, and risk observations linked to their source locations.
3. Treat AI output as an assistive interpretation, never as legal advice or a substitute for professional review.
4. Require human review for consequential decisions.
5. Keep uploaded documents private and treat their contents as untrusted input.

## Local development

Requirements: Python 3.12, Node.js 20+, npm, and Docker Desktop.

1. Copy `.env.example` to `.env` and adjust values if needed.
2. Start local dependencies: `docker compose up -d`.
3. Install the FastAPI service: `cd backend-fastapi && pip install -e '.[dev]'`.
4. Configure `backend-fastapi/.env` using `.env.example` and provide distinct JWT secrets.
5. Start the API: `uvicorn app.main:app --reload --port 3001`.
6. API health: `GET http://localhost:3001/api/v1/health`. Domain routes are being ported; use the legacy NestJS service for features not yet migrated.

The initial health endpoint is `GET /api/v1/health`.

## Repository layout

- `backend-fastapi/` — target Python API, SQLAlchemy/Alembic foundation, and Pytest suite
- `backend/` — legacy NestJS API retained during feature-parity migration
- `web/` — Next.js + TypeScript web client
- `apps/mobile/` — planned Expo client
- `packages/shared-types/` — planned shared API contracts
- `docs/` — architecture, decisions, and delivery notes
- `infrastructure/` — deployment assets

## Responsible use

CLAUSELY can help surface contract language and organize review. It does not determine legal enforceability, provide legal advice, or guarantee that an automated finding is correct. Users should verify every important finding against the original document and consult qualified counsel where appropriate.

## License

No license has been selected yet. Until a license is added, standard copyright applies to this repository.

## Product and engineering standards

- [Product, technical and UX specification](docs/product-and-ux-spec.md)
- [Security hardening checklist](docs/security-hardening-checklist.md)
- [API rate limiting](docs/api-rate-limiting.md)
- [Design, UX and launch standards](docs/design-and-launch-standards.md)
- [Launch readiness checklist](docs/launch-readiness-checklist.md)
- [AI-assisted maintenance and cleanup prompt](docs/ai-assisted-maintenance.md)

The web client remains on Next.js and TypeScript. Its current API integration still targets the legacy NestJS service until the corresponding FastAPI routes are ported. The mobile client remains planned. Configure CORS_ORIGINS to include the web origin before local browser use.


## Web client

See [web/README.md](web/README.md) for setup. Copy `web/.env.example` to `web/.env.local`, install dependencies in `web/`, and run `npm run dev`. The API must be running and its CORS allowlist must include `http://localhost:3000`.


## Python backend migration

See [Python backend migration plan](docs/python-backend-migration.md) for the migration sequence and feature-parity gates. The FastAPI CI workflow runs Python 3.12, Ruff, and Pytest independently. No production database migration or deployment has been performed.

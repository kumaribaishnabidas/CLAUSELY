# CLAUSELY

CLAUSELY is a contract intelligence platform for organizing agreements, reviewing clauses with traceable evidence, tracking important dates, and maintaining an auditable contract history.

## Project status

The repository currently runs two backend implementations during a controlled migration: the established NestJS/Prisma service and a Python 3.12/FastAPI service. The Next.js web client still uses the NestJS API for the established product workflow. FastAPI has a verified subset of authentication, contract, clause-review, and audit operations. NestJS will remain active until API and schema parity, migration rehearsal, and client regression checks are complete.

The project is **not production-ready**. Mobile delivery, remaining backend parity, durable production document storage, production security configuration, legal review, and deployment remain open. See [the delivery roadmap](docs/DELIVERY_ROADMAP.md) and [launch readiness checklist](docs/launch-readiness-checklist.md).

## Architecture

- **Web:** Next.js 15, React 19, TypeScript
- **Mobile target:** React Native with Expo SDK 51 (not yet implemented)
- **Current backend:** NestJS + TypeScript modular monolith
- **Migration backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic
- **Database:** PostgreSQL 16; Prisma remains the current NestJS schema owner while the SQLAlchemy mapping is verified
- **Background work:** Redis/BullMQ in the current service; Python worker migration is incremental
- **Documents:** private local storage in the current upload flow; production object storage is still required
- **API:** REST under `/api/v1`
- **Testing:** Jest, Pytest with PostgreSQL 16 CI, TypeScript checks, and Playwright
- **Delivery:** Docker Compose and GitHub Actions

The system is intentionally a modular monolith with separately run worker processes. Microservices are not part of the initial architecture.

## Contract processing principles

1. Preserve uploaded originals and treat each contract version as immutable.
2. Link extracted text, clauses, dates, and review findings to their source locations.
3. Treat AI output as an assistive interpretation, never as legal advice.
4. Require human review for consequential decisions.
5. Keep uploaded documents private and treat their contents as untrusted input.

## Local development

Requirements: Python 3.12, Node.js 20+, npm, and Docker Desktop.

1. Copy `.env.example` to `.env` and configure local values.
2. Start local dependencies with `docker compose up -d`.
3. Install the FastAPI service: `cd backend-fastapi && pip install -e '.[dev]'`.
4. Configure `backend-fastapi/.env` from its example file and use distinct local secrets.
5. Start FastAPI: `uvicorn app.main:app --reload --port 3001`.
6. The API health endpoint is `GET /api/v1/health`. The web client still targets the NestJS service for product workflows not yet migrated.

See [web/README.md](web/README.md) for the Next.js client setup.

## Repository layout

- `backend-fastapi/` — target Python API, SQLAlchemy models, Alembic configuration, and Pytest suite
- `backend/` — current NestJS API, Prisma schema, document pipeline, and established domain operations
- `web/` — Next.js web client
- `docs/` — architecture, security, product decisions, and delivery tracking

## Responsible use

CLAUSELY surfaces contract language and organizes review. It does not determine legal enforceability, provide legal advice, or guarantee automated findings. Verify important findings against the original document and consult qualified counsel where appropriate.

## Engineering references

- [Product, technical and UX specification](docs/product-and-ux-spec.md)
- [Security hardening checklist](docs/security-hardening-checklist.md)
- [API rate limiting](docs/api-rate-limiting.md)
- [Design, UX and launch standards](docs/design-and-launch-standards.md)
- [Launch readiness checklist](docs/launch-readiness-checklist.md)
- [Delivery roadmap](docs/DELIVERY_ROADMAP.md)
- [Python backend migration](docs/python-backend-migration.md)

## License

No license has been selected. Until a license is added, standard copyright applies.

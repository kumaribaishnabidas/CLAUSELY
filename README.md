# CLAUSELY

CLAUSELY is a contract intelligence platform. It helps teams organize agreements, understand important clauses, track obligations and dates, compare contract versions, and review potential risks with traceable evidence.

## Project status

This repository is being established as a modular TypeScript application. The initial backend foundation uses NestJS, PostgreSQL, Prisma, and Docker Compose. Product functionality will be delivered incrementally; this starter is not yet a production-ready contract analysis service.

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

Requirements: Node.js 20+, npm, and Docker Desktop.

1. Copy `.env.example` to `.env` and adjust values if needed.
2. Start local dependencies: `docker compose up -d`.
3. Install backend dependencies: `cd backend && npm install`.
4. Generate Prisma Client: `npx prisma generate`.
5. Apply migrations when the initial migration is added: `npx prisma migrate dev`.
6. Start the API: `npm run start:dev`.

The initial health endpoint is `GET /api/v1/health`.

## Repository layout

- `backend/` — NestJS API, Prisma schema, and tests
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

The web client now includes a working sign-in/registration flow and an API-connected first workspace screen. The mobile client remains planned. Configure CORS_ORIGINS to include the web origin before local browser use.


## Web client

See [web/README.md](web/README.md) for setup. Copy `web/.env.example` to `web/.env.local`, install dependencies in `web/`, and run `npm run dev`. The API must be running and its CORS allowlist must include `http://localhost:3000`.

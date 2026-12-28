# Delivery roadmap

This roadmap reflects the implementation currently present in the repository. A completed item means code and automated verification exist; it does not imply a production deployment.

## Foundation and delivery

- [x] Public repository, architecture notes, engineering standards, and environment templates
- [x] NestJS modular-monolith API with PostgreSQL/Prisma and Redis local services
- [x] FastAPI migration service using Python 3.12, Pydantic v2, SQLAlchemy 2, and Alembic
- [x] Docker-based local dependencies and GitHub Actions for backend, FastAPI/PostgreSQL integration, and secret scanning
- [x] Web application foundation, responsive layouts, error/empty/loading states, metadata, FAQ, and legal-draft pages
- [ ] Add and verify lockfiles for every independently installable application
- [ ] Complete clean-clone build and end-to-end verification on a supported local environment

## Identity and workspace access

- [x] Registration, login, access/refresh tokens, refresh rotation, and persisted refresh-session revocation
- [x] Organization creation, membership, and OWNER/ADMIN/MEMBER/REVIEWER roles
- [x] Organization-scoped contract queries and membership validation
- [x] Role-gated contract updates, archive, audit, and clause-review operations
- [ ] Expand tenant-isolation and role-matrix tests across every contract, version, clause, suggestion, and audit endpoint
- [ ] Move browser authentication to Secure, HttpOnly, SameSite cookies with a documented CSRF strategy before production

## Contract records and document processing

- [x] Contract create/list/detail/update/archive operations
- [x] Contract version records, private local PDF upload validation, checksum, and access-controlled text retrieval in the existing NestJS service
- [x] PDF text extraction worker and processing-state lifecycle
- [x] Clause segmentation with source offsets, human review, and audit history
- [x] Rule-based clause suggestions with optional schema-validated AI provider support in NestJS
- [x] Python API support for contract CRUD, version/text reads, clause segmentation/review, suggestion listing/decisions, and audit reads
- [x] Expiry/renewal metadata and upcoming-renewal schedule in NestJS
- [ ] Port upload, extraction, suggestion generation, and renewal schedule to FastAPI and prove parity before retiring NestJS
- [ ] Add OCR for scanned PDFs, malware scanning, retention/deletion workflows, and durable private object storage
- [ ] Complete version-to-version comparison and obligation/reminder workflows

## Web and mobile clients

- [x] Next.js contract workspace, upload flow, extracted-text and clause review, suggestion decisions, and renewal metadata UI
- [x] Responsive baseline, command palette, keyboard shortcuts, and explicit loading/error/empty states
- [ ] Switch the web client to FastAPI only after parity and contract tests pass
- [ ] Add Expo React Native mobile application and verify Android/iOS builds
- [ ] Complete accessibility, browser/device, and end-to-end regression testing

## Production readiness

- [x] Baseline security headers, exact CORS allowlist, API rate limiting, and secret scanning
- [x] PostgreSQL 16 CI integration tests for mapped SQLAlchemy models and contract API persistence/audit events
- [ ] Validate Alembic migrations against a restored Prisma-compatible schema; do not run against production as a test
- [ ] Use Redis-backed shared rate limits and production-grade secret/key management
- [ ] Configure HTTPS, trusted proxy settings, observability, alerting, backups, and a tested restore procedure
- [ ] Complete legal review, privacy/support contact details, accessibility and performance audits
- [ ] Deploy web, API, worker, and database to selected providers; verify health checks and rollback
- [ ] Run a documented production smoke test before public launch

## Acceptance principles

- Every consequential clause finding links to source evidence and remains subject to human review.
- Organization data must not be accessible across tenant boundaries.
- Original documents are immutable and stored privately.
- AI output is assistive and is not legal advice.
- No production migration or deployment is considered complete without an observed successful run and rollback plan.

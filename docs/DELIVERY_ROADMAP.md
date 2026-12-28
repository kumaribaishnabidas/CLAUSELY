# Delivery roadmap

## Sprint 0 — Repository foundation
- [x] Establish repository documentation and project conventions
- [x] Add NestJS API starter and health endpoint
- [x] Add PostgreSQL and Redis local services
- [x] Add initial Prisma domain schema
- [ ] Add package lockfile and verify clean installation
- [ ] Add automated build and test checks

## Sprint 1 — Identity and workspace access
- Authentication with short-lived access tokens and refresh-token rotation
- Organization creation, membership, and role-based authorization
- Tenant-isolation tests for every organization-scoped query

## Sprint 2 — Contract records and secure files
- Contract CRUD and immutable version records
- Private object storage with signed upload/download flows
- File type, size, checksum, and access validation

## Sprint 3 — Extraction pipeline
- Background job processing with Redis and BullMQ
- PDF/DOCX text extraction and OCR fallback
- Persist extraction runs and source-location references

## Sprint 4 — Assisted contract review
- Provider-independent AI adapter with schema validation
- Clause, obligation, important-date, and risk extraction
- Evidence references, confidence metadata, and human review workflow

## Sprint 5 — Comparison and reminders
- Version-to-version comparison
- Obligation and expiry dashboards
- Scheduled notifications with retry and deduplication

## Sprint 6 — Clients and production readiness
- Next.js web application and Expo mobile application
- Audit logging, rate limits, security review, observability, backups
- Deployment documentation and end-to-end tests

## Acceptance principles
- Every important AI finding links back to source text.
- Organization data is inaccessible across tenant boundaries.
- Original documents are never silently overwritten.
- A demo or seeded result is clearly identified as demo data.

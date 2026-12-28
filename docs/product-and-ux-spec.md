# CLAUSELY — Product, Technical and UX Specification
## Product requirements
CLAUSELY helps teams organize agreements, preserve uploaded versions, extract searchable text, segment clauses, review suggested classifications, and maintain an attributable history. It is an assistive workflow, not legal advice.
### Goals
- Preserve uploaded originals and link every finding to its source version and text offsets.
- Keep contract processing, review state, ownership, and next actions understandable.
- Enforce organization isolation and role-based access.
- Require human review for consequential decisions; never present AI output as verified legal interpretation.
### Core journeys
1. Sign in or register.
2. Select a workspace and open the contract dashboard.
3. Create a contract record and upload a PDF.
4. Follow PENDING, PROCESSING, COMPLETED, or FAILED status.
5. Inspect extracted text and clause segments with source context.
6. Accept/reject suggestions or manually classify clauses.
7. Inspect audit history and archive contracts when appropriate.
Email verification, workspace invitations, and read-only roles must remain marked as planned until implemented.
### Non-functional requirements
- Tenant isolation on every organization-owned resource; explicit authorization on reads and writes.
- Private document storage, bounded uploads and responses, safe worker retries, traceable errors.
- Deterministic tests for segmentation offsets, retry reconciliation, authorization, and failure recovery.
- External AI analysis is opt-in, time-bounded, validated, and subject to organizational approval.
## Technical requirements
Approved stack: Next.js + TypeScript web client (planned); React Native + Expo mobile client (planned); NestJS modular-monolith API; PostgreSQL + Prisma; separate worker process; Redis + BullMQ as intended queue layer; private S3-compatible storage as target. Current upload implementation uses private local filesystem storage and a persistent shared volume. REST API prefix is /api/v1. Jest is in use; Supertest and Playwright are future coverage. Docker Compose and GitHub Actions support delivery.
Do not add Supabase, Firebase, Clerk, Stripe, microservices, or Kubernetes solely because a reference graphic lists them. Keep the existing approved stack unless an architecture decision documents a change.
Current backend features include authentication, organization-scoped contract APIs, PDF upload, extraction, clause segmentation, human review, suggestion decisions, audit history, and optional provider abstraction. Web and mobile clients are not yet present.
## App flow
Sign in → workspace → contract dashboard → contract detail → upload version → processing status → clauses and source text → human review → audit history.
## UI/UX design brief
Use a calm document-workspace visual system, readable typography, neutral surfaces, one restrained accent, a 4px spacing base, WCAG 2.2 AA contrast, visible focus, and reduced-motion support.
Navigation should provide Overview, Contracts, Review Queue, Audit History, and Settings only when corresponding screens and permissions exist. Contract detail can organize Summary, Versions, Clauses, and Activity.
Essential states: skeleton loading; helpful empty states; explicit processing and failure states; saved/unsaved feedback; retry-safe errors; keyboard focus; screen-reader announcements; responsive narrow-screen layouts.
### SaaS UX patterns
1. Optimistic updates only for reversible low-risk actions; wait for server confirmation on uploads and review decisions.
2. Skeleton loaders for lists and detail panels.
3. Command palette for navigation and common safe actions.
4. Persistent workspace sidebar.
5. Complete loading, empty, error, and success states.
6. Autosave only for drafts with conflict handling and save indicators.
7. Debounced contract search.
8. Throttle repeated expensive refreshes; server remains authoritative.
9. Smart client validation mirrored by DTO validation.
10. Bulk archive/reassignment only after preview and authorization.
11. Reusable tables for contracts, versions, and audit history.
12. Filters for status, counterparty, owner, dates, and review state when supported by data.
13. Accessible, discoverable keyboard shortcuts.
14. Defer tier indicators until subscription entitlements exist.
15. Collect only necessary onboarding information.
16. Referral/affiliate pages are outside current scope.
17. Provide a useful custom 404 route.
18. Make review and reading workflows mobile-usable.
19. Protect destructive actions with confirmation and server authorization.
20. Graceful error recovery must explain whether work was saved and how to retry.
## Data model
The current Prisma schema is authoritative. Core entities: User, Organization, Membership, Contract, ContractVersion, ContractClause, ClauseAnalysisSuggestion, AuditLog, and RefreshSession. Versions belong to contracts; clauses and suggestions belong to versions; memberships connect users and organizations. Do not invent client-side schema fields.
## Delivery plan
1. Foundation: auth, organization scope, contract CRUD; API tests pass.
2. Document lifecycle: private upload and extraction worker; retry tests pass.
3. Review workflow: segmentation, suggestions, human decisions; offsets and decision preservation verified.
4. Governance: audit history and tenant/role tests.
5. Web client: dashboard, detail, review queue; Playwright critical paths.
6. Mobile client: responsive review/status; accessibility tests.
7. Production readiness: S3-compatible storage, OCR decision, observability, backups, security review.
## Product boundary
Clause categories are suggestions, not legal conclusions. Verify important findings against the original agreement and consult qualified counsel for legal interpretation.
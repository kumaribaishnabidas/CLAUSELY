# CLAUSELY — Launch readiness and UX implementation tracker

This is an evidence-based checklist, not a claim of launch readiness. A checked item must have an implementation and verification record. A blank item remains work.

## Product and UX

- [x] Clear primary action: create a contract; upload a PDF to a contract.
- [x] Real product workflow: authenticated contract records and document upload call the API.
- [x] Responsive layout baseline.
- [x] Explicit loading, empty and retry states are implemented in the initial workspace.
- [x] Human review is clearly distinguished from automated clause suggestions.
- [ ] Clause review, document viewer, risk and audit-history pages.
- [ ] Reusable data table with filtering, sorting, pagination and bulk actions.
- [x] Command palette (Ctrl/Cmd+K) and keyboard shortcuts.
- [ ] Autosave for long-form review notes (only when a notes feature exists).
- [ ] Onboarding and workspace setup completion.
- [ ] Complete accessibility checks for keyboard navigation, contrast and screen-reader announcements.
- [ ] Test every internal and external link on the deployed domain.

## Launch and discoverability

- [x] Page-specific metadata title and description.
- [x] Custom 404 page.
- [x] robots.txt and sitemap.xml generation.
- [x] Privacy notice and terms pages exist as clearly marked legal drafts.
- [x] FAQ page.
- [x] Favicon and social sharing metadata.
- [ ] Replace legal placeholders and obtain jurisdiction-specific legal review.
- [ ] Set production canonical origin and verify canonical URLs.
- [ ] Add analytics only after provider selection and privacy/consent review.
- [ ] Add cookie consent before any non-essential cookie or tracking technology is enabled. Current web client does not use analytics or advertising cookies.
- [ ] Configure verified support/privacy/security contact details.
- [ ] Production accessibility, broken-link and performance audits.

## Security — current implementation evidence

- [x] .env files are ignored by Git; only blank example templates are committed.
- [x] JWT access and refresh authentication and persisted refresh-session revocation.
- [x] Organization membership and role checks on contract operations.
- [x] Input DTO validation rejects unknown fields.
- [x] PDF size, extension, MIME and signature checks; private local storage.
- [x] Exact CORS origin allowlist and baseline security headers.
- [x] Gitleaks CI scans repository content and commit history.
- [ ] Rate limiting for authentication, uploads and expensive endpoints.
- [ ] Production HttpOnly/Secure/SameSite cookie-based session architecture and CSRF strategy.
- [ ] Production HTTPS, TLS termination and trusted-proxy verification.
- [ ] Malware scanning, quotas, retention and deletion workflows.
- [ ] Tenant-isolation tests for every resource and role.
- [ ] Production secret manager, key rotation and spend limits for optional AI provider.
- [ ] Production deployment configuration, debug-mode review and backup restore test.

## UX patterns

| Pattern | Current status |
|---|---|
| Optimistic updates | Not yet; mutations wait for server confirmation |
| Skeleton loaders | Implemented for contract loading |
| Command palette | Implemented with Ctrl/Cmd+K quick actions |
| Persistent sidebar | Desktop sidebar and compact mobile navigation are implemented; device-level verification remains open |
| Loading, empty and error states | Implemented for the current contract list and create flow |
| Autosave | Not applicable until editable review notes exist |
| Debouncing / throttling | API throttling implemented; no high-frequency search input currently exists |
| Smart validation | Native constraints and API DTO validation |
| Bulk actions | Not yet |
| Reusable data table | Not yet |
| Advanced filters | Not yet |
| Keyboard shortcuts | Ctrl/Cmd+K and Escape implemented |
| Tier indicators | Not applicable; no paid tiers |
| Onboarding capture | Basic registration only |
| Referral pages | Not applicable until a referral programme exists |
| Custom 404 | Added |
| Mobile layouts | Baseline responsive CSS; verify on devices |
| Destructive action protection | Archive is an explicit API action; UI confirmation still needed |
| Graceful error recovery | Contract list retry implemented; token refresh/session-expiry flow remains open |

## Render deployment naming plan

The Render project will be named **CLAUSELY**. Planned service names are:

- `clausely-web` — Next.js frontend.
- `clausely-api` — current NestJS API and document worker runtime, until feature parity is verified.
- `clausely-fastapi` — incremental FastAPI service; do not route production traffic to it until parity and schema compatibility are verified.
- `clausely-postgres` and `clausely-redis` — managed data services, with production backup and access controls configured.

Deployment remains gated on closing the release checklist, validating environment variables and database migrations against a production-like database, and completing a staging smoke test. No Render service has been created yet.

## Release gate

Do not call this production-ready until the unchecked security, legal, accessibility, deployment and operational items are closed with evidence.

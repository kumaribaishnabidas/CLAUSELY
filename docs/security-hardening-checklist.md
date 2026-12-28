# CLAUSELY — Security Hardening Checklist
This checklist is not a certification. Mark items complete only with code and test/operational evidence.
## Identity and access
- [x] Passwords are hashed.
- [x] Access and refresh tokens are used; refresh sessions are persisted and revocable.
- [x] Contract routes require authentication and organization membership.
- [x] Mutations and review operations enforce roles.
- [x] Add global in-memory API rate limiting plus stricter registration, login, refresh and document-upload limits. Multi-instance shared-store limiting remains open.
- [ ] Add email verification and account recovery before production.
- [ ] Review JWT issuer, audience, expiry, rotation, and secret management.
- [ ] Add tenant-isolation tests for every contract, version, clause, and audit route.
## Input and documents
- [x] DTO validation rejects unknown fields.
- [x] PDF extension, MIME type, signature, and 25 MB limit are checked.
- [x] Files use server-generated keys and private local storage.
- [x] SHA-256 checksum is recorded.
- [ ] Add malware scanning and organization storage quotas.
- [ ] Ensure logs never contain document text, tokens, or storage credentials.
- [ ] Treat extracted text as untrusted prompt input; test prompt-injection and data-exfiltration defenses.
## API and browser controls
- [x] API adds baseline security headers including nosniff, frame denial, referrer policy, permissions policy, and a restrictive API content policy.
- [x] Next.js web client adds CSP, nosniff, frame denial, referrer policy, permissions policy and production-only HSTS; validate the policy against the final deployment origin.
- [x] CORS uses an exact comma-separated origin allowlist from CORS_ORIGINS; wildcard credentials are not enabled.
- [ ] Replace in-memory throttling with a shared Redis-backed store before horizontal scaling.
- [ ] Disable debug mode and return generic internal errors in production.
- [ ] Protect or disable interactive API docs in production as appropriate.
- [ ] Verify TLS termination and trusted proxy configuration.
## Secrets and infrastructure
- [x] Environment files are ignored and Gitleaks CI scans repository content/history; continue rotating any externally exposed credentials.
- [ ] Use a production secret manager and rotate exposed credentials.
- [ ] Encrypt backups and object storage; test restoration.
- [ ] Use least-privilege database and storage identities.
- [ ] Move local document storage to private S3-compatible storage before multi-instance production.
- [ ] Define retention, deletion, and legal-hold policies.
- [x] Dependabot weekly update PRs are configured for backend, web and GitHub Actions; review each advisory before merging.
## Worker and AI provider
- [x] Worker constrains resolved file paths to the storage root.
- [x] Provider calls have timeouts and validate categories, offsets, and evidence.
- [ ] Add concurrency limits, queue backpressure, and metrics.
- [ ] Add provider spend limits, data-processing approval, and tenant-level enablement.
- [ ] Redact provider errors and test adversarial document instructions.
Record commit, test, environment, and reviewer for each completed item. A passing build is not a security review.
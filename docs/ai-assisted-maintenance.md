# CLAUSELY — AI-Assisted Engineering Maintenance
Run after every meaningful feature and before release. Inspect the complete diff and surrounding modules before editing.
## Reusable cleanup and security prompt
You are reviewing CLAUSELY as a senior engineer. Find dead code, duplicate logic, unused components, redundant abstractions, unreachable branches, stale comments, unused dependencies, and unnecessary complexity introduced by this change.
Trace routes through controllers, services, guards, Prisma models, workers, and tests. Verify organization isolation and role checks. Check document privacy, upload validation, storage path safety, secret handling, AI-provider boundaries, and audit behavior.
Verify retries preserve human decisions when source text is unchanged and reset stale review state when source text changes. Add tests for success, invalid input, unauthorized access, cross-organization access, concurrency, retry, and failure recovery.
Prefer the smallest safe change. Do not refactor unrelated modules or replace the approved stack. Do not delete migrations, audit records, compatibility behavior, or apparently unused code until references are checked.
Run Prisma validation/generation, build, and full Jest suite. Report exact commands and results; never claim a check passed unless it ran. Summarize findings by severity and changed files. If no safe cleanup is justified, say so.
Never weaken authentication, authorization, validation, tenant isolation, document privacy, or auditability. AI output is not legal advice.
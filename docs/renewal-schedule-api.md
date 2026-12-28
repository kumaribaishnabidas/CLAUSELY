# Upcoming contract renewal schedule

`GET /api/v1/contracts/renewals/upcoming?days=90` returns up to 200 non-archived contracts in the authenticated user's selected organization that have an expiry date or renewal date on or before the end of the requested window.

- `days` is optional and defaults to 90. Valid values are whole numbers from 1 through 365.
- `X-Organization-Id` is required when the account belongs to more than one organization.
- Contracts with past dates are included and marked `OVERDUE`; dates from today through the window end are marked `UPCOMING`.
- Results include the contract title, counterparty, status, expiry date, renewal date, and notice period.
- Contracts with no recorded expiry or renewal date are omitted.

This endpoint provides an operational schedule only. It does not determine legal notice deadlines, infer dates from contract text, or send reminders. Verify obligations against the executed agreement and your organization's legal process.
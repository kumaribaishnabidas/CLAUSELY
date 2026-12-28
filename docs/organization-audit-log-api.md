# Organization Audit Log API

## List recent audit events

`GET /api/v1/contracts/audit-logs?limit=50`

Requires a valid access token and membership in the selected organization. Only organization owners and administrators can read audit events.

When the account belongs to more than one organization, include:

`X-Organization-Id: <organization-id>`

The optional `limit` query parameter defaults to 50 and is capped at 100. Results are returned newest first and are restricted to the selected organization.

Each result includes the actor user ID, action, entity type and ID, optional metadata, and creation timestamp. Current contract create, update, and archive operations write audit records transactionally with the corresponding contract change.

## Access and limitations

- Members and reviewers cannot read the organization audit feed.
- A caller cannot select an organization without verified membership.
- This endpoint is a bounded recent-events feed, not a complete export or cursor-paginated audit archive.
- Retention, export, actor display-name enrichment, and tamper-evident archival remain future work.

# Contract workspace API

All routes require a valid access token:

`Authorization: Bearer <access-token>`

When an account belongs to multiple organizations, include:

`X-Organization-Id: <organization-id>`

A user with exactly one organization membership can omit the header. The selected organization is always checked against the authenticated user's membership.

## Update contract

`PATCH /api/v1/contracts/:id`

Example body:

```json
{
  "title": "Updated supplier agreement",
  "counterparty": "Example Supplier Ltd"
}
```

At least one supported field is required. OWNER, ADMIN, and REVIEWER members can update contract metadata. Organization membership and contract ownership are checked before the update.

## Archive contract

`POST /api/v1/contracts/:id/archive`

Only OWNER and ADMIN members can archive a contract. Archiving changes its status to `ARCHIVED`; it does not delete the contract or its versions. Repeating the request for an already archived contract is idempotent.

## Security note

These endpoints enforce organization membership and role checks at the API layer. Contract creation, metadata updates, and archiving each write an `AuditLog` record in the same database transaction as the contract change. Each record stores the organization, actor user ID, action, entity type, entity ID, and timestamp. Update records also list the changed field names; they do not copy contract text into audit metadata. An audit-log read/export endpoint and retention policy are not included yet.

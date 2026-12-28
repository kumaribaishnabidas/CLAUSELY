# Contract expiry and renewal tracking

CLAUSELY stores optional contract-level administrative dates:

- `expiryDate`: expiry date recorded by the contract team.
- `renewalDate`: date recorded for a renewal event or review.
- `noticePeriodDays`: integer from 0 through 3650.

These fields are optional and are not inferred from uploaded contract text. Users with the existing contract update permission (OWNER, ADMIN, or REVIEWER) can create them with a contract or update them through `PATCH /api/v1/contracts/:id`.

Example request:

```json
{
  "expiryDate": "2027-06-30",
  "renewalDate": "2027-05-30",
  "noticePeriodDays": 30
}
```

The API validates ISO date strings and the notice-period range. Contract updates are written to the organization audit log, including the names of changed fields. The contract workspace provides a date-entry form.

These fields are operational metadata only. CLAUSELY does not decide whether a notice is legally sufficient, calculate a legal deadline, or provide legal advice. Teams should verify dates and obligations against the executed agreement and their own legal process.

## Database rollout

Apply the migration with the normal Prisma deployment process:

```bash
npx prisma migrate deploy
npx prisma generate
```

Existing contracts remain valid because all three fields are nullable.
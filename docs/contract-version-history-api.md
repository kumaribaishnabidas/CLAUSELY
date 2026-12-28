# Contract version history API

The contract version history endpoint exposes the version timeline without returning private storage paths or the extracted document body.

## Endpoint

`GET /api/v1/contracts/:id/versions?offset=0&limit=20`

Authentication: access JWT.

Organization selection follows the contracts API. If the account belongs to more than one organization, send the intended `X-Organization-Id` header. Membership is verified before the contract is read.

## Pagination

- `offset`: zero-based non-negative integer; defaults to `0`.
- `limit`: integer from 1 to 100; defaults to `20`.
- Results are ordered by version number descending, newest first.
- The response includes `total` and `nextOffset`; `nextOffset` is null when there are no more results.
- Invalid pagination values return `400 Bad Request`. A contract outside the selected organization returns `404 Not Found`.

## Response fields

Each version contains only:

- `id`, `version`
- `fileName`, `mimeType`, `checksum`
- `processingStatus`, `processedAt`, `createdAt`

The endpoint intentionally omits `storageKey`, extracted document text, and processing error details. Retrieve extracted text through the separately scoped extracted-text endpoint.

The contract list and contract detail responses also limit their included version records to this safe metadata set. File storage identifiers and extracted document contents must not be exposed through general contract listing responses.

## Example

```json
{
  "contractId": "contract-id",
  "versions": [
    {
      "id": "version-id",
      "version": 3,
      "fileName": "agreement-v3.pdf",
      "mimeType": "application/pdf",
      "checksum": "sha256:...",
      "processingStatus": "COMPLETED",
      "processedAt": "2026-12-28T12:00:00.000Z",
      "createdAt": "2026-12-28T11:55:00.000Z"
    }
  ],
  "total": 3,
  "offset": 0,
  "limit": 20,
  "nextOffset": null
}
```

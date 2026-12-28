# Reading extracted contract text

CLAUSELY exposes extracted PDF text through an authenticated, organization-scoped endpoint:

`GET /api/v1/contracts/:id/versions/:versionId/text`

The caller must provide a valid access token. If the account belongs to multiple organizations, include `X-Organization-Id`. The contract and version are both resolved inside that organization-scoped contract, so a version identifier cannot be used to read a different contract's document.

## Query parameters

- `offset`: zero-based character offset; defaults to `0`.
- `limit`: number of characters to return; defaults to `5000`; maximum is `20000`.

Example:

```http
GET /api/v1/contracts/contract_123/versions/version_2/text?offset=0&limit=5000
Authorization: Bearer <access-token>
X-Organization-Id: org_123
```

The response includes version processing metadata, the requested text slice, the total extracted character count, and `nextOffset` when more text remains. Use the returned offset for the next request. Offsets count JavaScript string characters (UTF-16 code units), not bytes or PDF page numbers.

Before extraction completes, `text` is an empty string and `processingStatus` indicates the current state. A failed extraction includes a bounded processing error. The endpoint does not return the private storage key or the original PDF bytes.

This endpoint provides extracted text only. It does not yet identify clauses, interpret legal meaning, or provide AI-generated risk assessments. Scanned/image-only PDFs still require a separately configured OCR capability.

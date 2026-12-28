# Clause segmentation

After a PDF's searchable text is extracted, the document worker performs deterministic paragraph segmentation and stores the resulting source-linked segments as `ContractClause` records.

## What a segment represents

A segment is a contiguous paragraph-like block from the extracted text. Each record stores:

- `sequence`: one-based order within the contract version.
- `text`: exact extracted text for the segment.
- `startOffset` and `endOffset`: zero-based, end-exclusive character offsets into `ContractVersion.extractedText`.
- `category`: initially `UNCLASSIFIED`; no legal classification is inferred by this worker.

Offsets use JavaScript string indexing (UTF-16 code units). They are offsets in the extracted text, not PDF page coordinates. Blank lines delimit segments. Line breaks inside a paragraph are retained. This is a deterministic preparation step, not AI extraction and not legal advice.

## API

`GET /api/v1/contracts/:id/versions/:versionId/clauses?offset=0&limit=100`

Requires a valid access token and, for accounts with multiple organizations, the `X-Organization-Id` header. The API verifies the contract belongs to the selected organization and the version belongs to that contract.

- `offset`: zero-based result index, default `0`.
- `limit`: page size, default `100`, maximum `500`.

The response includes the version's processing status, ordered clauses, total count, and `nextOffset` for pagination. The endpoint does not return storage paths or the original PDF.

## Reprocessing and lifecycle

Clause records are replaced transactionally when a version is successfully processed again. The unique constraint on `(contractVersionId, sequence)` prevents duplicate sequence numbers. Deleting a contract version cascades to its clause records.

A version that has not completed extraction has no available clause segments. A failed extraction does not produce clauses. Scanned PDFs still need OCR before segmentation can run.

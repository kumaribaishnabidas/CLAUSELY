# Clause segmentation and human review

After a PDF's searchable text is extracted, the document worker performs deterministic paragraph segmentation and stores the resulting source-linked segments as `ContractClause` records.

## What a segment represents

A segment is a contiguous paragraph-like block from the extracted text. Each record stores:

- `sequence`: one-based order within the contract version.
- `text`: exact extracted text for the segment.
- `startOffset` and `endOffset`: zero-based, end-exclusive character offsets into `ContractVersion.extractedText`.
- `category`: initially `UNCLASSIFIED`; a reviewer may assign a category.
- `reviewStatus`: initially `PENDING`; a reviewer can confirm or reject the categorization.

Offsets use JavaScript string indexing (UTF-16 code units). They are offsets in the extracted text, not PDF page coordinates. Blank lines delimit segments, including Windows CRLF blank lines. Line breaks inside a paragraph are retained. This is a deterministic preparation step, not AI extraction and not legal advice.

## List clauses

`GET /api/v1/contracts/:id/versions/:versionId/clauses?offset=0&limit=100`

Requires a valid access token and, for accounts with multiple organizations, the `X-Organization-Id` header. The API verifies the contract belongs to the selected organization and the version belongs to that contract.

- `offset`: zero-based result index, default `0`.
- `limit`: page size, default `100`, maximum `500`.

The response includes the version's processing status, ordered clauses, total count, and `nextOffset` for pagination. Each clause includes its current `reviewStatus`, `reviewedByUserId`, and `reviewedAt` values so clients can display review progress without making a second request.

## Human review

`PATCH /api/v1/contracts/:id/versions/:versionId/clauses/:clauseId/review`

Requires an access token and a workspace role of `OWNER`, `ADMIN`, or `REVIEWER`. The request body must include a supported category and an explicit review decision:

```json
{
  "category": "CONFIDENTIALITY",
  "reviewStatus": "CONFIRMED"
}
```

Supported categories are `PAYMENT`, `TERMINATION`, `CONFIDENTIALITY`, `LIABILITY`, `INDEMNIFICATION`, `INTELLECTUAL_PROPERTY`, `DATA_PROTECTION`, `GOVERNING_LAW`, `RENEWAL`, and `GENERAL`. The review decision must be `CONFIRMED` or `REJECTED`.

The API stores the reviewer account ID and review timestamp. It writes a `CONTRACT_CLAUSE_REVIEWED` audit event in the same database transaction. Re-review updates the existing decision and produces another audit event.

## Reprocessing and lifecycle

Clause records are reconciled transactionally by sequence when a version is processed again. If a segment's text and source offsets are unchanged, its category and human review decision are retained. If the source segment changes, its category is reset to `UNCLASSIFIED` and its review state to `PENDING`, preventing an old decision from silently applying to changed text. Segments no longer present are removed, and the unique constraint on `(contractVersionId, sequence)` prevents duplicate sequence numbers. Deleting a contract version cascades to its clause records. The worker regenerates pending keyword suggestions. Accepted and rejected decisions are retained for unchanged source segments; if a segment's text or offsets change, suggestions tied to that segment are invalidated and regenerated so a stale decision cannot remain attached to different source text. Suggestions for removed segments are also deleted.

A version that has not completed extraction has no available clause segments. A failed extraction does not produce clauses. Scanned PDFs still need OCR before segmentation can run.

## Scope and limitations

The worker does not assign legal categories, determine risk, or generate legal conclusions. The category is only a reviewer-entered label. A confirmed category means a human reviewer confirmed the label, not that the contract is legally compliant or safe. Risk scoring and AI-assisted suggestions require a separately designed, evidence-grounded workflow.

## Evidence-linked category suggestions

The document worker also creates provisional category suggestions using the versioned `KEYWORD_RULES_V1` rule set. These are transparent keyword matches, not an AI model output and not legal-risk findings. Each suggestion stores the matched source phrase and exact absolute source offsets, along with its method version. A clause can receive more than one category suggestion.

List suggestions:

`GET /api/v1/contracts/:id/versions/:versionId/suggestions?status=PENDING`

The optional status filter accepts `PENDING`, `ACCEPTED`, or `REJECTED`.

A workspace OWNER, ADMIN, or REVIEWER can decide a suggestion:

`PATCH /api/v1/contracts/:id/versions/:versionId/suggestions/:suggestionId/decision`

Body:

```json
{ "status": "ACCEPTED" }
```

Accepting a suggestion applies its category to the corresponding clause and records the reviewer and timestamp as a confirmed human review. Rejecting a suggestion records the decision but does not alter the clause category or review status. Both decisions create an organization audit event.

These keyword suggestions can miss relevant clauses or match terms without understanding their legal context. They are navigation and review aids only. They do not establish enforceability, compliance, or legal risk, and must not replace qualified human review.


## Analysis provider boundary

The document worker calls the `ClauseAnalysisProvider` interface. The default `KeywordRulesClauseAnalysisProvider` is deterministic and local; it remains active unless a remote provider is explicitly configured.

An optional OpenAI-compatible chat-completions adapter can be enabled with `CLAUSE_ANALYSIS_PROVIDER=openai-compatible`, `CLAUSE_ANALYSIS_API_KEY`, and `CLAUSE_ANALYSIS_MODEL`. `CLAUSE_ANALYSIS_BASE_URL` defaults to `https://api.openai.com/v1`; remote endpoints must use HTTPS (HTTP is permitted only for localhost development). `CLAUSE_ANALYSIS_TIMEOUT_MS` defaults to 20 seconds and is bounded between 1 and 120 seconds. No API key or model is required when the default keyword provider is used. The remote provider is opt-in and sends extracted contract paragraph text to the configured provider; operators must assess their data-processing terms and obtain the necessary organizational approval before enabling it.

The model is instructed to return evidence-linked category suggestions only. Before any provider output is persisted, the worker validates that each suggestion references an existing clause, uses an allowed category, has valid absolute offsets, and quotes an exact substring at those offsets. Duplicate clause/category suggestions and missing method-version metadata are rejected. Suggestions record the provider/model and prompt version in their method-version field. Invalid output fails processing rather than silently creating a confirmed review decision. Provider output remains provisional and never changes a human-confirmed category by itself.

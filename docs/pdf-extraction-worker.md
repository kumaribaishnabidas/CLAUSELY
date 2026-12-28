# PDF extraction worker

## Processing lifecycle

Uploading a PDF through `POST /api/v1/contracts/:id/versions/upload` creates a contract version with `processingStatus=PENDING`. The API stores the file privately, records its checksum and metadata, and moves the contract to `PROCESSING`.

Run the worker separately from the API:

```bash
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npm run build
npm run start:document-worker
```

The worker polls PostgreSQL for pending contract versions, claims each version before processing, reads the file from `CONTRACT_STORAGE_DIR`, and extracts searchable text from the PDF. It stores the extracted text, processing timestamp, and status on the contract version.

- Successful extraction sets the version to `COMPLETED`.
- If all versions have completed, the contract moves from `PROCESSING` to `READY_FOR_REVIEW`.
- Invalid, unreadable, or text-free PDFs are marked `FAILED`; the error is stored on the version.
- Scanned image-only PDFs need OCR. OCR is not part of this worker.
- The worker can run as a separate process/container and uses the same PostgreSQL database and persistent document volume as the API.

## Configuration

- `DATABASE_URL`: PostgreSQL connection string.
- `CONTRACT_STORAGE_DIR`: private persistent directory shared with the API; defaults to `./var/contracts`.
- `DOCUMENT_WORKER_POLL_MS`: polling interval in milliseconds; defaults to 3000 and must be at least 250.

## Operational notes

Keep the storage directory private and backed up. Do not serve uploaded files directly from a public web directory. Run the database migrations before deploying the worker. The current implementation uses database polling and a single-worker claim guard; production deployments should add stale-job recovery, OCR for scanned documents, malware scanning, and operational metrics before running at larger scale.

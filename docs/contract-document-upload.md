# Contract document version upload

## Endpoint

`POST /api/v1/contracts/:id/versions/upload`

The endpoint requires a valid access token and a verified membership in the selected organization. If the account belongs to more than one organization, send `X-Organization-Id`. Only organization owners, administrators, and reviewers can upload a version.

Send a multipart/form-data request with one file part named `file`:

```http
POST /api/v1/contracts/contract-id/versions/upload
Authorization: Bearer <access-token>
X-Organization-Id: <organization-id>
Content-Type: multipart/form-data
```

## Validation and persistence

- PDF only: the filename extension, declared MIME type, and PDF signature are checked.
- Maximum upload size is 25 MB; the server accepts one file per request.
- The API generates the storage key; callers cannot choose a filesystem path.
- Files are written with restrictive file permissions beneath `CONTRACT_STORAGE_DIR` (default: `./var/contracts`).
- A SHA-256 checksum and the original display filename are stored with a monotonically increasing contract version.
- Contract status moves to `PROCESSING` and the upload is recorded in the organization audit log in the same database transaction as version creation.
- If the database transaction fails, the newly written file is removed.

## Deployment requirements and current scope

Set `CONTRACT_STORAGE_DIR` to a persistent, private volume mounted by the API service. The directory must not be exposed as a public static directory. Back it up together with the database.

This first implementation uses private local filesystem storage. It is suitable for a single API instance with a durable shared volume; it is not a multi-region or horizontally scaled object-storage solution. An S3-compatible storage adapter, malware scanning, PDF content extraction, asynchronous processing, and download authorization endpoints are not included yet. The `PROCESSING` status is a lifecycle marker and does not mean extraction has completed.

# Documents Module (Document Vault)

The **Documents module** (`src/modules/documents/`) gives users a private, searchable vault for storing bank statements, invoices, receipts, insurance policies, tax filings, agreements, and KYC/ID proofs with inline previews, time-limited signed downloads, and automated email expiry reminders.

---

## Model (`documents` collection)

Defined in `src/modules/documents/model.ts`:
- `userId`: string (indexed, session-scoped)
- `title`: string (max 160 chars)
- `type`: `'bank_statement' | 'invoice' | 'receipt' | 'policy' | 'tax' | 'agreement' | 'id_proof' | 'other'`
- `tags`: `string[]` (normalized lowercase, up to 12 tags)
- `linkedEntity`: `{ type: 'account' | 'loan' | 'investment' | 'group', id: string } | null`
- `file`: `{ url, storageKey, storageProvider, name, size, mimeType }`
- `expiryDate`: `Date | null`
- `expiryReminderSentAt`: `Date | null`
- `notes`: string (max 2,000 chars)
- `deletedAt`: `Date | null`

### Indexes
- `{ userId: 1, deletedAt: 1, createdAt: -1 }`
- `{ userId: 1, type: 1, deletedAt: 1 }`
- `{ userId: 1, tags: 1, deletedAt: 1 }`
- `{ userId: 1, 'linkedEntity.type': 1, 'linkedEntity.id': 1, deletedAt: 1 }`
- `{ deletedAt: 1, expiryDate: 1 }`

---

## Storage Abstraction & Upload Security (`src/modules/documents/storage.ts`)

1. **Allowed File Types**: `PDF`, `JPG`, `PNG`, `XLSX`, `DOCX` up to **10 MB** (`10 * 1024 * 1024` bytes).
2. **Magic-Byte Verification**: `detectDocumentMimeFromBytes()` inspects `%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`, and OOXML ZIP package markers (`xl/` for XLSX, `word/` for DOCX). Spoofed MIME headers, SVG, HTML, and executables are rejected.
3. **Virus-Scan Hook**: `scanDocumentForViruses()` blocks the standard EICAR test signature locally and optionally POSTs bytes to `VIRUS_SCAN_WEBHOOK_URL`.
4. **Storage Providers**:
   - **S3-Compatible** (`S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`): Pure Node AWS SigV4 uploads, deletes, and native 10-minute presigned GET URLs.
   - **Vercel Blob** (`BLOB_READ_WRITE_TOKEN`): Authenticated Blob REST uploads with HMAC-signed proxy download URLs.
   - **Local FS Sandbox** (`.finflow-documents/`): Development fallback with strict `path.resolve` containment checks.

---

## Endpoints

- `GET /api/documents` — Paginated list with search, type, tag, linked entity, and expiry filters + vault stats.
- `POST /api/documents` — Multipart upload (`file` + metadata).
- `GET /api/documents/[id]` — Fetch single document metadata.
- `PATCH /api/documents/[id]` — Update metadata (JSON or multipart), replace the attached file (cleaning up the prior object), or restore a soft-deleted record (`{ "restore": true }`).
- `DELETE /api/documents/[id]` — Soft-delete with immediate Undo support in UI.
- `GET /api/documents/[id]/download` — Issues 10-minute signed URL when `?sign=1`, or streams authorized bytes with `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
- `GET / POST /api/cron/documents-expiry` — Daily cron (`0 5 * * *` UTC) sending Nodemailer reminders for documents expiring within 14 days (7-day cooldown).

---

## UI (`/documents`)

- **Vault KPI Strip**: Total documents, total vault size, expiring within 30 days, and expired count.
- **Filter & View Bar**: Search, type filter, tag filter, expiry filter, and animated **Grid / List toggle**.
- **Drag-and-Drop Upload & Replace Modal**: Real byte-level upload progress bar via `http.uploadFormDataWithProgress()`.
- **Preview Drawer**: Inline PDF iframe and image preview using signed URLs, metadata grid, signed download button, edit/replace, and delete with `ConfirmDialog` + Undo toast.

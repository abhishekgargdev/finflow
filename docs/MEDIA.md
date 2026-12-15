# Unified Media Service & Cloudinary Integration

FinFlow handles all file uploads, profile avatars, expense receipts, vault documents, editorial blog/OG covers, and temporary spreadsheet imports through one centralized **Media Service** (`src/modules/media/` + `src/lib/cloudinary.ts`). No business module imports or communicates with the Cloudinary SDK directly.

---

## 1. Folder Convention & Upload Kinds

Every upload is organized inside Cloudinary under a strict environment- and workspace-scoped folder path:

```text
finflow/<env>/<workspaceId>/<kind>/<uuid>
```

Upload policies are config-driven in `src/constants/media.ts` (`MEDIA_RULES`):

| Kind | Allowed Formats | Max Size | Delivery Type | Access / Behavior |
| --- | --- | --- | --- | --- |
| `avatar` | `jpg`, `jpeg`, `png`, `webp`, `avif` | `5 MB` | `upload` (public) | Face-aware square crop (`c_fill,g_face,w_512,h_512`), EXIF stripped |
| `receipt` | `jpg`, `jpeg`, `png`, `webp`, `pdf` | `10 MB` | `authenticated` (private) | Signed short-lived delivery URLs, EXIF stripped |
| `document` | `pdf`, `jpg`, `jpeg`, `png`, `webp`, `xlsx`, `docx` | `10 MB` | `authenticated` (private) | Signed delivery URLs + PDF page-1 JPG thumbnails (`pg_1,f_jpg`) |
| `blog_cover` | `jpg`, `jpeg`, `png`, `webp`, `avif` | `10 MB` | `upload` (public) | Admin-only (`userRole === 'admin'`), `f_auto,q_auto`, EXIF stripped |
| `og_image` | `jpg`, `jpeg`, `png`, `webp` | `5 MB` | `upload` (public) | Admin-only (`userRole === 'admin'`), `f_auto,q_auto`, EXIF stripped |
| `import_file` | `xlsx`, `csv` | `5 MB` | `authenticated` (private) | Temporary (`temporary: true`, 24h TTL; auto-deleted right after `/api/import/parse`) |

---

## 2. Two-Step Signed Upload Flow & Security

1. **Client signs (`POST /api/media/sign`)**:
   - Validates `kind`, file size, format, MIME type, and `adminOnly` RBAC checks with Zod + `withApi()`.
   - Creates a pending `MediaUploadIntent` scoped to `{ userId, workspaceId }` and returns a server-signed parameter set (`signature`, `timestamp`, `folder`, `publicId`, `apiKey`, `uploadUrl`).
   - `CLOUDINARY_API_SECRET` **never leaves the server**.
2. **Direct Browser Upload**:
   - The client uploads directly to Cloudinary over XHR with live upload progress and `AbortController` cancellation support (or uses a safe local fallback when Cloudinary credentials are absent in development).
3. **Server Verification & Registration (`POST /api/media/register`)**:
   - Verifies the uploaded `publicId` strictly begins with `finflow/<env>/<workspaceId>/<kind>/` (prevents folder spoofing or cross-tenant hijacking).
   - Queries Cloudinary Admin API (`fetchCloudinaryAsset`) to verify canonical format, bytes, dimensions, and resource type, deleting the remote asset automatically if policy checks fail.
   - Records the `Media` document, marks the intent registered, invalidates the Redis usage cache, and emits `media.uploaded`.

---

## 3. Asset Delivery & Privacy

- **Public Assets (`avatar`, `blog_cover`, `og_image`)**: Served via `src/lib/cloudinary-url.ts` (`buildCloudinaryPublicUrl`, `buildCloudinarySrcSet`) and `<AppImage cloudinaryPublicId="..." />` with automatic `f_auto`, `q_auto`, `fl_strip_profile`, and responsive `srcset` widths (`320`, `640`, `960`, `1280`, `1600`).
- **Private Assets (`receipt`, `document`, `import_file`)**: Always use `deliveryType: 'authenticated'`. Accessing `GET /api/media/[id]/url` checks workspace ownership and returns a short-lived signed Cloudinary URL (`MEDIA_LIMITS.SIGNED_URL_TTL_SECONDS = 300s`).
- **PDF Thumbnails**: Documents and PDF receipts generate first-page raster previews automatically (`pg_1,w_480,c_limit,fl_strip_profile,f_jpg,q_auto`).

---

## 4. Deletion Queue & Orphan Cleanup Jobs

| Job Name | Schedule (UTC) | Endpoint | Purpose |
| --- | --- | --- | --- |
| `media-delete-retry` | `*/15 * * * *` | `/api/jobs/media-delete-retry` | Retries failed Cloudinary asset deletions queued in `BackgroundJobModel` (`type: 'media_delete'`) with exponential backoff. |
| `media-orphan-cleanup` | `0 3 * * *` | `/api/jobs/media-orphan-cleanup` | Cleans unregistered upload intents and temporary `import_file` uploads older than 24 hours. |

---

## 5. Reusable Client Components (`src/components/media/` & `AppImage`)

- **`<MediaUploader />`**: Drag-and-drop zone, optional mobile camera capture (`capture="environment"`), live upload progress bar, cancel/retry, and inline validation feedback.
- **`<AvatarUploader />`**: Interactive square zoom & pan cropper modal (`512x512` WebP) wired to `kind="avatar"` uploads and delete callbacks.
- **`<ImageGallery />`**: Responsive thumbnail grid + modal lightbox with next/previous navigation, PDF iframe previews, and on-demand signed delivery URLs.
- **`<StorageUsageCard />`**: Displays workspace + Cloudinary storage quota progress, kind breakdown, and an 80% warning alert banner (`usage.isNearLimit`).
- **`<AppImage cloudinaryPublicId="..." />`**: Enhanced Next.js `<Image>` primitive with automatic `f_auto,q_auto` Cloudinary URLs and responsive `sizes`.

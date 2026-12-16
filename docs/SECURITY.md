# FinFlow Security Architecture & Hardening

FinFlow handles sensitive personal financial records, OAuth tokens, and uploaded legal/tax documents. Security controls are enforced by default at every layer.

---

## 1. Authentication & Session Security

- **Password Hashing**: Passwords are hashed with `bcryptjs` (cost factor 12) and `passwordHash` has `select: false` on `UserModel` so it is never accidentally serialized.
- **HttpOnly JWT Cookies**: Access and refresh sessions use `httpOnly`, `SameSite=Lax`, `Secure` (in production) cookies signed with `AUTH_SECRET` (`>= 32` characters, HS256).
- **Refresh Token Rotation & Revocation**: Refresh tokens are stored as SHA-256 hashes in `auth_tokens` with MongoDB TTL auto-expiry. Users can inspect active sessions and revoke individual or all other devices in **Settings → Security**.
- **Account Lockout**: Repeated failed login attempts increment `failedLoginAttempts` and enforce a temporary lockout window (`lockoutUntil`) alongside sliding-window IP/user rate limits (`LOGIN_ATTEMPT`: 5 attempts / 15 min).
- **Optional 2FA (TOTP)**: RFC 6238 6-digit TOTP authenticator setup with QR code, encrypted TOTP secret (AES-256-GCM), and 8 SHA-256-hashed one-time backup codes.

---

## 2. Authorization & Multi-Tenant Isolation

- **Server-Side Identity Only**: Every authenticated API handler obtains `userId` strictly from the verified JWT session cookie via `withApi({ requireAuth: true })`. Client-supplied `userId` fields are never trusted.
- **Mandatory Scoping in `BaseRepository`**: Every read, update, soft-delete, and aggregation injects `{ userId, deletedAt: null }`, preventing IDOR (Insecure Direct Object Reference) across tenants.
- **NoSQL Injection Prevention**: `sanitizeMongoInput()` in `src/lib/mongoose.ts` strips `$`-prefixed keys and `__proto__`/`constructor`/`prototype` keys from untrusted filter inputs; regex search strings pass through `escapeRegex()`.
- **Sort Allowlisting**: `BaseRepository` accepts only explicitly allowlisted sort fields per model.

---

## 3. CSRF, Rate Limiting & Cron Authentication

- **Same-Origin Verification**: `withApi()` runs `verifyMutationOrigin()` on every mutating request (`POST`, `PUT`, `PATCH`, `DELETE`), validating `Origin`/`Referer` against the request host and `APP_URL`.
- **Upstash Sliding-Window Rate Limits**:
  - `AUTH_STRICT`: 5 requests / 60s
  - `LOGIN_ATTEMPT`: 5 requests / 15m
  - `AI_STRICT`: 10 requests / 60s
  - `API_NORMAL`: 60 requests / 60s
- **Cron Verification**: Every `/api/cron/*` route validates `Authorization: Bearer <CRON_SECRET>` using `crypto.timingSafeEqual()` to prevent timing side channels.

---

## 4. Encryption at Rest & Secret Hygiene

- **AES-256-GCM Token Encryption (`src/lib/crypto.ts`)**: Stored Google OAuth refresh tokens and 2FA TOTP secrets are encrypted with authenticated AES-256-GCM using a 32-byte key derived from `ENCRYPTION_KEY`, random 12-byte IVs, and 16-byte auth tags.
- **Zero Client Secret Exposure**: All API keys (`GEMINI_API_KEYS`, `GROK_API_KEY`, `NVIDIA_API_KEY`, `GOOGLE_CLIENT_SECRET`, `S3_SECRET_ACCESS_KEY`, `BLOB_READ_WRITE_TOKEN`, `SMTP_PASS`, `VAPID_PRIVATE_KEY`) exist strictly in server-only `process.env` validated by `src/config/env.ts`.
- **PII-Redacting Logger (`src/lib/logger.ts`)**: Automatically strips authorization headers, cookies, tokens, passwords, and financial PII before writing structured logs.

---

## 5. File Upload, Document Vault & Export Safety

- **Binary Magic-Byte Inspection**: Uploaded receipts, avatars, and Document Vault files are verified by actual file header signatures (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`, OOXML ZIP containing `xl/` or `word/` markers) rather than trusting browser MIME headers. SVG, HTML, and executable files are rejected.
- **Strict Size Limits**: Receipts `<= 500 KB`, Excel/CSV imports `<= 5 MB`, Document Vault files `<= 10 MB`.
- **Malware Scan Hook**: `scanDocumentForViruses()` blocks the EICAR test signature by default and supports delegating bytes to `VIRUS_SCAN_WEBHOOK_URL` (e.g., ClamAV microservice).
- **Time-Limited Signed Download URLs**: Document downloads use 10-minute signed URLs (native AWS SigV4 presigned URLs on S3 or constant-time HMAC-SHA256 query signatures bound to `{ documentId, userId, disposition, exp }`).
- **Safe Download Headers**: `/api/documents/[id]/download` enforces `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and forces `Content-Disposition: attachment` for non-PDF/non-image files (XLSX/DOCX).
- **Formula-Injection Defense**: CSV exports and Google Sheets writes neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` so exported spreadsheets cannot trigger formula execution.

---

## 6. Safe Rendering & SSRF Defenses

- **HTML & Markdown Safety**: Email templates escape all dynamic values via `escapeHtml()`. The in-app Docs & Help page renders Markdown through `react-markdown` with raw HTML disabled and blocks `javascript:`/`data:` link schemes.
- **Path Traversal Prevention**: Local document storage and the in-app Markdown reader validate every path against a strict allowlist and confirm `path.resolve(...)` stays strictly inside the permitted root directory.
- **Web Push SSRF Protection**: Push subscription endpoints must be `https:` and are checked against private/loopback IP ranges and hostnames before dispatch.

---

## 7. HTTP Security Headers & Content Security Policy (`next.config.ts`)

Every response served by Next.js includes hardened security headers:

- **`Content-Security-Policy`**: Restricts `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, allows Google Fonts / Firebase / Google APIs explicitly, restricts `frame-ancestors`, and enables `upgrade-insecure-requests` in production.
- **`Strict-Transport-Security`**: `max-age=63072000; includeSubDomains; preload`
- **`X-Content-Type-Options`**: `nosniff`
- **`Referrer-Policy`**: `strict-origin-when-cross-origin`
- **`Permissions-Policy`**: Disables unused hardware capabilities (`camera=(), microphone=(), geolocation=(), payment=(), usb=()`).
- **`poweredByHeader: false`**: Removes the `X-Powered-By: Next.js` fingerprint header.
- **No-Cache Service Worker & Auth Routes**: `/sw.js` serves `Cache-Control: no-cache, no-store, must-revalidate` with `Service-Worker-Allowed: /`; `/api/auth/*` and all API error responses enforce `Cache-Control: no-store`.

---

## 8. Input Sanitization, Secret Scrubbing & Dependency Audit

- **JSON Payload Operator Guard (`src/lib/sanitize.ts`)**: `withApi()` inspects every JSON body via `hasUnsafeMongoOperatorKey()` before Zod validation, rejecting `$`-prefixed operators, dot-notation paths, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
- **Cookie-Aware CSRF Protection**: `withApi()` enforces `verifyMutationOrigin()` on all authenticated routes and any mutation carrying session/refresh cookies (including `/api/auth/refresh` and `/api/auth/logout`).
- **Secret Pattern Scrubbing (`src/lib/logger.ts`)**: Redacts sensitive keys (`*secret*`, `*password*`, `*token`) and scrubs embedded `Bearer`, `AIza...`, `sk-...`, `xai-...`, `nvapi-...`, and `mongodb+srv://user:pass@` strings from log output and error stacks.
- **PWA Multi-User Privacy**: Signing out posts `CLEAR_API_CACHE` to the active Service Worker, clears TanStack Query cache, and removes cached account/category dropdown snapshots from `localStorage`.
- **Dependency Audit (`bun audit --prod`)**:
  - `exceljs` transitive advisories (`unzipper`, `glob`, `uuid`): FinFlow only calls `workbook.xlsx.load(buffer)` in memory and never extracts archive paths to disk, mitigating Zip Slip (`unzipper`).
  - `postcss` advisories: Only executed at build time over trusted local Tailwind CSS sources, never over untrusted user CSS.



---

## Production Hardening (v1.9.0+)

### Privacy & Data Rights (`src/modules/privacy/`)
- **Self-Service Personal Data Export (`GET /api/privacy/export`)**: Generates a pure TypeScript CRC-32 `.zip` archive containing both `personal-data.json` and a formula-neutralized multi-sheet `finflow-data.xlsx` workbook.
- **App-Level JSON Backup & Restore (`GET /api/privacy/backup`, `POST /api/privacy/backup/restore`)**: Validates backup payloads with Zod (`backupPayloadSchema`) and runs transactional restores scoped strictly to the authenticated `userId`.
- **7-Day Grace-Period Account Deletion (`GET/POST/DELETE /api/privacy/account-deletion`, `POST /api/privacy/account-deletion/cancel`)**: Schedules permanent purge 7 days out, sends a Nodemailer confirmation email containing a single-use cancellation token, and executes permanent erasure via `/api/cron/data-retention` only after the grace window expires.
- **Versioned Consents (`GET/POST /api/privacy/consents`)**: Persists immutable consent records for Terms, Privacy Policy, and Cookie Preferences (`ConsentRecordModel`), integrated directly with `CookieBanner`.
- **Automated Data Retention Cron (`GET/POST /api/cron/data-retention`, daily `03:15 UTC`)**: Purges expired auth tokens (>7d), old audit logs (>365d), old read notifications (>90d), and accounts whose 7-day deletion grace period has elapsed.

### Additional Security Controls
- **Bot & Brute-Force Protection**: Hidden honeypot fields (`website`) plus optional Cloudflare Turnstile verification (`src/lib/turnstile.ts`) on `/api/auth/signup` and `/api/contact` whenever `TURNSTILE_SECRET_KEY` is configured, paired with Upstash sliding-window rate limits per route class (`AUTH_STRICT`, `AI_STRICT`, `CONTACT_HOURLY`, `FEEDBACK_HOURLY`, `DEFAULT`).
- **Suspicious-Login Email Alerts**: `authService.login()` compares incoming `(ipAddress, deviceLabel)` against the last 20 successful sign-ins via `isSuspiciousLoginFingerprint()`. When both network and device are unseen, an alert email is sent with a direct link to revoke sessions.
- **Headers & CSP**: `next.config.ts` ships strict `Content-Security-Policy` (including Cloudflare Turnstile hosts), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and `Referrer-Policy: strict-origin-when-cross-origin`.
- **Encrypted Sensitive Fields**: OAuth refresh tokens and TOTP 2FA secrets are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`, 32-byte hex key).
- **Dependency Audit & Secret Scanning**: Run `npm run audit:deps` (`scripts/security-audit.mjs`) in CI and locally to scan `src/` for accidental secret literals and `NEXT_PUBLIC_*` leaks alongside `npm audit --omit=dev --audit-level=high`. Enable GitHub Secret Scanning + Push Protection on the repository before going live.

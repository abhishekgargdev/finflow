# FinFlow Deployment Runbook (Vercel + Managed Services)

FinFlow is architected for zero-server deployment on **Vercel** using Next.js App Router Route Handlers and Vercel Cron Jobs.

---

## 1. Provision Managed Infrastructure

### A. MongoDB Atlas
1. Create an Atlas cluster (M0 free tier or M10+ for production SLAs).
2. Create a database user with `readWrite` role on the `finflow` database.
3. Configure **Network Access → IP Access List**:
   - **Recommended**: Use the official **Vercel + MongoDB Atlas Integration** (automated network peering / managed credentials).
   - **Manual**: Add `0.0.0.0/0` (required for Vercel Serverless Functions' dynamic egress IPs) and enforce strong database credentials + TLS (`retryWrites=true&w=majority`).
4. Save the SRV URI as `MONGODB_URI`.

### B. Upstash Redis
1. Provision a Redis instance in [Upstash Console](https://console.upstash.com/) in the same region as your Vercel deployment (e.g., `ap-south-1` / `iad1`).
2. Copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (used by `@upstash/redis` for dashboard/market caching and `@upstash/ratelimit` for sliding-window rate limits).

### C. Document Storage (Choose One)
- **Option 1 — S3-Compatible (AWS S3, Cloudflare R2, Backblaze B2, MinIO)**:
  - Create a **private** bucket (no public ACLs needed; FinFlow generates native 10-minute SigV4 presigned GET URLs).
  - Set `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- **Option 2 — Vercel Blob**:
  - Enable Blob Storage in your Vercel project and connect `BLOB_READ_WRITE_TOKEN`.

### D. SMTP Email & Web Push (Optional but Recommended)
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` (e.g., Resend SMTP, Postmark, AWS SES, or Gmail App Password).
- Generate Web Push VAPID keys once:
  ```bash
  npx web-push generate-vapid-keys
  ```
  Save `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`.

### E. Google Cloud Console (Google Sign-In & Sheets Sync)
1. Enable **Google Sheets API** and **Google Drive API**.
2. Add scopes `https://www.googleapis.com/auth/spreadsheets` and `https://www.googleapis.com/auth/drive.file`.
3. Add authorized redirect URIs:
   - `http://localhost:3000/api/google/callback`
   - `https://<your-production-domain>/api/google/callback`
4. Save `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

---

## 2. Generate Cryptographic Secrets

```bash
# AUTH_SECRET (>= 32 chars)
openssl rand -base64 32

# ENCRYPTION_KEY (64 hex chars = 32 bytes for AES-256-GCM)
openssl rand -hex 32

# CRON_SECRET (>= 16 chars)
openssl rand -hex 24
```

---

## 3. Vercel Project Settings, Environments & Region Alignment

### Project Settings (Vercel Dashboard → Project Settings)
- **Framework Preset**: Next.js
- **Node.js Version**: `22.x` (automatically read from `.nvmrc` / `package.json#engines`)
- **Install Command**: `pnpm install --frozen-lockfile`
- **Build Command**: `pnpm build`
- **Output Directory**: `.next` (default)

### Function Region Close to MongoDB Atlas
- Deploy Vercel Serverless Functions in the **same cloud region** as your MongoDB Atlas primary cluster and Upstash Redis instance to minimize transaction and query latency:
  - **India / South Asia**: Vercel `bom1` (Mumbai) + MongoDB Atlas `ap-south-1` + Upstash `ap-south-1`.
  - **Southeast Asia**: Vercel `sin1` (Singapore) + MongoDB Atlas `ap-southeast-1`.
  - **US East**: Vercel `iad1` (Washington, D.C.) + MongoDB Atlas `us-east-1`.
- Set **Functions → Function Region** in Vercel Project Settings (and optionally `regions` in `vercel.json` on Pro/Enterprise).

### Environment Variable Groups (Development · Preview · Production)
Configure variables in **Vercel → Settings → Environment Variables** using separate groups:
1. **Development** (`.env.local` via `vercel env pull`): Local `APP_URL=http://localhost:3000`, development MongoDB cluster (`finflow_dev`), test SMTP inbox (e.g., Mailtrap/Ethereal), and `TURNSTILE_SECRET_KEY` left empty or set to Cloudflare test key.
2. **Preview** (PR branch deployments): Staging MongoDB database (`finflow_preview`), staging Upstash Redis, omit `APP_URL` or dynamically use `VERCEL_URL` (set explicit `APP_URL` for fixed staging branches), non-production `AUTH_SECRET` & `ENCRYPTION_KEY`, and **do not** share production `CRON_SECRET` or production Google OAuth credentials unless staging redirect URIs are registered.
3. **Production**: Dedicated production MongoDB Atlas M10+ cluster, production Upstash Redis, unique `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, production SMTP, S3/Blob bucket, Turnstile keys, and `SENTRY_DSN`.

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `APP_URL` | **Yes** | Prod / Preview | Canonical origin for CSRF, email links, and OAuth callbacks |
| `MONGODB_URI` | **Yes** | Dev / Preview / Prod | MongoDB Atlas SRV connection string |
| `AUTH_SECRET` | **Yes** | Dev / Preview / Prod | HS256 JWT signing secret (`>= 32` chars) |
| `CRON_SECRET` | **Yes** | Production | Bearer secret Vercel / QStash sends to `/api/cron/*` |
| `ENCRYPTION_KEY` | **Yes** | Dev / Preview / Prod | 32-byte hex key for AES-256-GCM token & TOTP encryption |
| `UPSTASH_REDIS_REST_URL` | Recommended | Preview / Prod | Redis cache & sliding-window rate limit endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | Preview / Prod | Upstash REST auth token |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` | Optional | Production | External QStash cron sync via `pnpm jobs:sync` |
| `GEMINI_API_KEYS` | Recommended | Dev / Preview / Prod | Up to 6 comma-separated Gemini keys (rotating pool) |
| `GROK_API_KEY` / `NVIDIA_API_KEY` | Optional | Preview / Prod | AI fallback providers |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Recommended | Production | Transactional & reminder emails |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Preview / Prod | Google Sign-In & Google Sheets 1-workbook sync |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Optional | Production | S3-compatible Document Vault storage |
| `BLOB_READ_WRITE_TOKEN` | Optional | Production | Alternative Vercel Blob Document Vault storage |
| `VIRUS_SCAN_WEBHOOK_URL` | Optional | Production | External ClamAV/malware webhook for uploads |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional | Production | Web Push notifications |
| `ALPHA_VANTAGE_API_KEY`, `FINNHUB_API_KEY`, `TWELVE_DATA_API_KEY`, `COINGECKO_API_KEY`, `NEWS_API_KEY` | Optional | Production | Live stock/ETF/crypto prices and market news |

---

## 4. Seed Demo Data (Optional)

Run the idempotent CLI seed script against a staging or local database to populate a realistic demo account (`demo@finflow.app`) across all modules:

```bash
MONGODB_URI="mongodb+srv://..." \
SEED_DEMO_PASSWORD="ChooseAStrongPassword1!" \
pnpm seed
```

Pass `SEED_FORCE=true` to wipe and recreate the demo user cleanly.

---

## 5. Verify Vercel Cron Jobs & QStash Sync (`vercel.json`)

Vercel automatically schedules all 12 cron routes defined in `vercel.json` and sends `Authorization: Bearer $CRON_SECRET`. If you also mirror schedules through Upstash QStash (for high-frequency retries or Hobby tier limits), sync them cleanly from `vercel.json`:

```bash
# Preview schedules without calling QStash
pnpm jobs:sync --dry-run

# Push schedules to Upstash QStash and prune stale schedules
APP_URL="https://finflow.vercel.app" QSTASH_TOKEN="..." CRON_SECRET="..." pnpm jobs:sync --prune
```

Manual smoke test against a deployed environment:
```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  https://your-domain.vercel.app/api/cron/documents-expiry
```

---

## 6. Post-Deployment Verification Checklist

- [ ] `GET /api/health` returns HTTP `200` with `{ "success": true }` and security headers (`CSP`, `HSTS`, `X-Content-Type-Options`).
- [ ] Sign up, verify email delivery, log in, and confirm `finflow_session` cookie has `HttpOnly; Secure; SameSite=None`.
- [ ] Confirm `/manifest.webmanifest`, `/sw.js`, `/pwa-192x192.png`, `/pwa-512x512.png`, `/pwa-maskable-192x192.png`, and `/pwa-maskable-512x512.png` return HTTP `200`.
- [ ] Toggle Offline in DevTools, queue an expense via `Alt+E`, return Online, and verify automatic IndexedDB sync.
- [ ] Run the full module checklist in [`docs/TEST_CHECKLIST.md`](./TEST_CHECKLIST.md).



---

## Observability, Uptime Probes & Backup Policy (v1.9.0+)

### Health & Readiness Probes
- **Liveness (`GET /api/health`)**: Returns HTTP `200` (or `503` if degraded) with app version, uptime, and MongoDB/Redis ping latency.
- **Readiness (`GET /api/ready`)**: Returns HTTP `200` when MongoDB is reachable and ready to serve traffic, or HTTP `503` during cold-start/outage.
- **Recommended Uptime Monitor**: Configure Better Stack, Checkly, or UptimeRobot to poll `GET https://<domain>/api/ready` every 60 seconds with a 10-second timeout and alert on 2 consecutive non-200 responses.

### Structured Logging, Slow Queries & Optional Sentry
- `src/lib/logger.ts` outputs single-line structured JSON with automatic `requestId` correlation from `AsyncLocalStorage` and exposes `logger.metric()` (used to track AI latency, provider fallbacks, and token estimates).
- `src/lib/mongoose.ts` attaches a slow-query plugin logging any MongoDB operation exceeding `SLOW_QUERY_THRESHOLD_MS` (default `200ms`).
- Setting `SENTRY_DSN` automatically enables zero-dependency Sentry envelope reporting for 5xx server exceptions in `src/lib/error-reporting.ts`.

### MongoDB Atlas Backup Policy & Restore Drill
1. **Continuous Cloud Backups (M10+ Atlas tier)**: Enable Continuous Backup with Point-in-Time Recovery (PITR) for the last 7 days, daily snapshots retained for 14 days, weekly snapshots for 4 weeks, and monthly snapshots for 12 months.
2. **App-Level Self-Service Backups**: Users can export/restore portable JSON snapshots via `GET /api/privacy/backup` and `POST /api/privacy/backup/restore` (or full ZIP JSON+Excel via `GET /api/privacy/export`).
3. **Quarterly Restore Drill Checklist**:
   - Restore the latest Atlas snapshot into a staging cluster (`finflow-restore-drill`).
   - Point staging `MONGODB_URI` to the restored cluster and verify `GET /api/ready` returns `200`.
   - Validate account balance checksums, latest `NetWorthSnapshot`, and `AuditLog` counts.
   - Document elapsed RTO/RPO and tear down the staging cluster.

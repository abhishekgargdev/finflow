# FinFlow — External Accounts & Integrations Setup Guide

This guide documents **every external account, OAuth configuration, API key, and environment variable** used by FinFlow (based on `src/config/env.ts` and `.env.example`), with step-by-step setup instructions and exact callback URLs.

> **Security:** Put real values only in your local `.env` (or hosting provider's encrypted environment settings). Never commit `.env` or paste real secrets into chat or Git history.

---

## 1. Quick Overview

| Service                         |           Status            | Environment Variables                                                                                                                    | Used For                                                                                   |
| :------------------------------ | :-------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| **Core App & Auth**             |      Required in prod       | `APP_URL`, `NODE_ENV`, `AUTH_SECRET`, `CRON_SECRET`                                                                                      | Canonical URLs, OAuth redirects, JWT signing, cron auth                                    |
| **MongoDB**                     |        **Required**         | `MONGODB_URI`                                                                                                                            | Primary database for all ledgers & users                                                   |
| **Google OAuth + Sheets/Drive** |          Optional           | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_KEY`                                                                             | "Continue with Google" login & Google Sheets/Drive sync                                    |
| **SMTP Email**                  |         Recommended         | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`                                                                         | Verification emails, password reset, digests, alerts, contact form                         |
| **Upstash Redis**               | Optional (prod recommended) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                     | Caching, rate limiting, idempotency replay                                                 |
| **AI Providers**                |          Optional           | `GEMINI_API_KEYS` (or `GEMINI_API_KEY`), `GROK_API_KEY`, `NVIDIA_API_KEY`                                                                | AI Advisor, insights enrichment, smart parsing                                             |
| **Cloudinary**                  |          Optional           | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`                              | Avatars, receipts, unified media uploads                                                   |
| **Blob / S3 Storage**           |          Optional           | `BLOB_READ_WRITE_TOKEN` or `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VIRUS_SCAN_WEBHOOK_URL` | Document Vault file storage & optional malware scan                                        |
| **Market Data & News**          |          Optional           | `ALPHA_VANTAGE_API_KEY`, `FINNHUB_API_KEY`, `TWELVE_DATA_API_KEY`, `COINGECKO_API_KEY`, `NEWS_API_KEY`                                   | Live stock/ETF/crypto prices & investment news                                             |
| **Web Push (VAPID)**            |          Optional           | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                                     | Browser/PWA push notifications                                                             |
| **Cloudflare Turnstile**        |          Optional           | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                                                                 | Bot protection on `/api/auth/signup` and `/api/contact`                                    |
| **Sentry & Telemetry**          |          Optional           | `SENTRY_DSN`, `SLOW_QUERY_THRESHOLD_MS`                                                                                                  | Server 5xx error reporting & slow MongoDB query warnings                                   |
| **Upstash QStash**              |          Optional           | `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`                                                    | Automated cron scheduling (`npm run jobs:sync`)                                            |
| **Admin / Website Flags**       |          Optional           | `ADMIN_EMAIL`, `CONTACT_OWNER_EMAIL`, `NEXT_PUBLIC_SHOW_PRICING`, `NEXT_PUBLIC_ANALYTICS_ID`                                             | Admin promotion, contact/feedback inbox recipient, pricing toggle, consent-gated analytics |

---

## 2. Generating Local Secrets (Windows PowerShell)

Run these commands in PowerShell to generate cryptographically random values without needing OpenSSL:

```powershell
# AUTH_SECRET (64 hex chars, >= 32 chars required)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# ENCRYPTION_KEY (64 hex chars / 32 bytes for AES-256-GCM OAuth token encryption)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# CRON_SECRET (48 hex chars, >= 16 chars required)
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"

# Web Push VAPID keys (optional)
npx web-push generate-vapid-keys
```

---

## 3. Google Cloud Setup (Google Login + Google Sheets & Drive Sync)

Both **Sign in with Google** and **Google Sheets / Drive Sync** share a single Google OAuth 2.0 Web Client.

### Step 1: Create a Google Cloud Project & Enable APIs

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., `FinFlow`).
3. Go to **APIs & Services → Library** and enable:
   - **Google Sheets API**
   - **Google Drive API**

### Step 2: Configure the OAuth Consent Screen

1. Go to **Google Auth Platform → Branding / OAuth consent screen** (or **APIs & Services → OAuth consent screen**).
2. Choose **External** (or **Internal** if strictly Google Workspace).
3. Fill in:
   - **App name**: `FinFlow`
   - **User support email**: your email address
   - **Developer contact information**: your email address
4. Under **Data Access / Scopes**, add:
   - `openid`
   - `email`
   - `profile`
   - `https://www.googleapis.com/auth/spreadsheets`
   - `https://www.googleapis.com/auth/drive.file` _(least-privilege: only files created/opened by FinFlow)_
5. While the app is in **Testing** mode, add every Google account you want to test with under **Audience → Test users**.

### Step 3: Create OAuth 2.0 Client Credentials

1. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Name: `FinFlow Web`.
4. Add **Authorized JavaScript origins**:
   - Local: `http://localhost:3000`
   - Production: `https://your-domain.com`
5. Add **BOTH** exact **Authorized redirect URIs** (FinFlow uses separate callbacks for login and Sheets sync):
   - **Google Sign-In callback** (`src/modules/auth/oauth.ts`):
     - Local: `http://localhost:3000/auth/callback`
     - Production: `https://your-domain.com/auth/callback`
   - **Google Sheets & Drive Sync callback** (`src/app/api/google/callback/route.ts`):
     - Local: `http://localhost:3000/api/google/callback`
     - Production: `https://your-domain.com/api/google/callback`
6. Click **Create** and copy **Client ID** and **Client Secret**.

### Step 4: Add to `.env`

```env
APP_URL="http://localhost:3000"
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
ENCRYPTION_KEY="your-64-hex-character-key"
```

### Step 5: Connect Inside FinFlow

- **Login**: Click **Continue with Google** on `/login` or `/signup`.
- **Google Sheets Sync**: Sign in → go to **Settings → Integrations** (`/settings?tab=integrations`) → click **Connect Google Sheets**. FinFlow creates/syncs a workbook named **`FinFlow Data`**.

> **Troubleshooting Note:** `APP_URL` must match the exact origin registered in Google Cloud Console (no trailing slash). If Google reports `redirect_uri_mismatch`, verify both `/auth/callback` and `/api/google/callback` match character-for-character. In production, `ENCRYPTION_KEY` (32+ chars) is mandatory so stored refresh tokens are encrypted with AES-256-GCM.

---

## 4. MongoDB (Required)

### Option A: MongoDB Atlas (Recommended for Production & Transactions)

1. Create a free cluster at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user (**Database Access**) and copy the password.
3. Allow your IP (or `0.0.0.0/0` for dynamic cloud hosting) under **Network Access**.
4. Copy the connection string (**Connect → Drivers**) and add the database name `finflow`:
   ```env
   MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/finflow?retryWrites=true&w=majority"
   ```

### Option B: Local / Standalone MongoDB

If your MongoDB instance is **standalone** (not a replica set), append `retryWrites=false`:

```env
MONGODB_URI="mongodb://127.0.0.1:27017/finflow?retryWrites=false"
```

> In development, `src/lib/mongoose.ts` automatically falls back to non-transactional writes on standalone MongoDB. For production, use a replica set (such as MongoDB Atlas) for full ACID transactions.

---

## 5. Email / SMTP (Nodemailer)

Required for email verification, password reset, weekly digests, overdue loan reminders, budget alerts, and `/contact` + feedback notifications.

### Option A: Gmail (Quick Setup)

1. Enable **2-Step Verification** on your Google account.
2. Go to [Google App Passwords](https://myaccount.google.com/apppasswords) and generate a 16-character App Password.
3. Configure `.env`:
   ```env
   SMTP_HOST="smtp.gmail.com"
   SMTP_PORT="587"
   SMTP_USER="your-email@gmail.com"
   SMTP_PASS="your-16-char-app-password"
   EMAIL_FROM="FinFlow <your-email@gmail.com>"
   ```

### Option B: Transactional SMTP Provider (Production Recommended)

You can use **Resend**, **Brevo**, **Mailgun**, **Postmark**, or **Amazon SES** — enter their SMTP host, port (`587` or `465`), username, password/API key, and a verified sender address in `EMAIL_FROM`.

---

## 6. Upstash Redis (Caching, Rate Limiting & Idempotency)

1. Sign up at [Upstash Console](https://console.upstash.com/) and create a **Redis** database.
2. Copy the **REST URL** and **REST Token** from the database details page:
   ```env
   UPSTASH_REDIS_REST_URL="https://your-db.upstash.io"
   UPSTASH_REDIS_REST_TOKEN="your-upstash-token"
   ```

> Without Redis configured, FinFlow logs a warning and gracefully bypasses cache operations in local dev.

---

## 7. AI Providers (Server-Side Only)

FinFlow supports automatic fallback/rotation across three providers. You only need **one** to enable AI Advisor features.

- **Google Gemini** (supports up to 6 comma-separated keys for quota rotation):
  - Create keys in [Google AI Studio](https://aistudio.google.com/apikey).
  ```env
  GEMINI_API_KEYS="key1,key2"
  # Or a single fallback key:
  GEMINI_API_KEY="your-single-gemini-key"
  ```
- **xAI Grok** (optional):
  - Create key at [xAI Console](https://console.x.ai/).
  ```env
  GROK_API_KEY="your-xai-grok-key"
  ```
- **NVIDIA NIM** (optional):
  - Create key at [NVIDIA Build](https://build.nvidia.com/).
  ```env
  NVIDIA_API_KEY="your-nvidia-key"
  ```

---

## 8. Media & Document Vault Storage

### Cloudinary (Avatars, Receipts & Unified Media)

1. Sign up at [Cloudinary](https://cloudinary.com/).
2. From the Dashboard, copy **Cloud Name**, **API Key**, and **API Secret**:
   ```env
   CLOUDINARY_CLOUD_NAME="your-cloud-name"
   CLOUDINARY_API_KEY="your-api-key"
   CLOUDINARY_API_SECRET="your-api-secret"
   NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME="your-cloud-name"
   ```

> Never prefix `CLOUDINARY_API_SECRET` with `NEXT_PUBLIC_`.

### Document Vault Storage (Choose One)

- **Vercel Blob**: Create a Blob store in Vercel and copy:
  ```env
  BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."
  ```
- **S3-Compatible** (AWS S3, Cloudflare R2, or MinIO):
  ```env
  S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
  S3_BUCKET="finflow-documents"
  S3_REGION="auto"
  S3_ACCESS_KEY_ID="your-access-key-id"
  S3_SECRET_ACCESS_KEY="your-secret-access-key"
  ```
- **Optional Virus Scan Webhook**:
  ```env
  VIRUS_SCAN_WEBHOOK_URL="https://your-scanner.example.com/scan"
  ```

---

## 9. Web Push Notifications (PWA / VAPID)

1. Generate a key pair:
   ```powershell
   npx web-push generate-vapid-keys
   ```
2. Add both keys and a contact email/URL:
   ```env
   NEXT_PUBLIC_VAPID_PUBLIC_KEY="your-public-key"
   VAPID_PRIVATE_KEY="your-private-key"
   VAPID_SUBJECT="mailto:support@your-domain.com"
   ```

---

## 10. Market Data & News Providers (Optional)

Used to enrich live quotes and news in **Investments** (`/investments`):

| Variable                | Provider                                                      | Notes                                  |
| :---------------------- | :------------------------------------------------------------ | :------------------------------------- |
| `ALPHA_VANTAGE_API_KEY` | [Alpha Vantage](https://www.alphavantage.co/support/#api-key) | Stocks/ETFs fallback                   |
| `FINNHUB_API_KEY`       | [Finnhub](https://finnhub.io/)                                | Equities quotes & market news          |
| `TWELVE_DATA_API_KEY`   | [Twelve Data](https://twelvedata.com/)                        | Multi-exchange historical/spot prices  |
| `COINGECKO_API_KEY`     | [CoinGecko](https://www.coingecko.com/en/api)                 | Optional higher rate limits for crypto |
| `NEWS_API_KEY`          | [NewsAPI](https://newsapi.org/)                               | Financial news feed                    |

---

## 11. Security, Bot Protection & Observability (Optional)

- **Cloudflare Turnstile** (enforced on `/api/auth/signup` and `/api/contact` when configured):
  1. Create a Turnstile widget in [Cloudflare Dashboard](https://dash.cloudflare.com/).
  2. Add your domains (include `localhost` for local testing).
  ```env
  NEXT_PUBLIC_TURNSTILE_SITE_KEY="your-site-key"
  TURNSTILE_SECRET_KEY="your-secret-key"
  ```
- **Sentry** (server-side 5xx exception reporting):
  ```env
  SENTRY_DSN="https://<key>@<org>.ingest.sentry.io/<project>"
  ```
- **MongoDB Slow-Query Warning Threshold** (default `200` ms):
  ```env
  SLOW_QUERY_THRESHOLD_MS="200"
  ```

---

## 12. Automated Scheduled Jobs / Crons (Upstash QStash)

FinFlow exposes cron routes under `/api/cron/*` protected by `CRON_SECRET`:

- `/api/cron/recurring`
- `/api/cron/bills`
- `/api/cron/loans-overdue`
- `/api/cron/investments-refresh`
- `/api/cron/networth`
- `/api/cron/google-sheets-sync`
- `/api/cron/documents-expiry`
- `/api/cron/ai-weekly-insights`
- `/api/cron/digest`
- `/api/cron/reports`
- `/api/cron/data-retention`
- `/api/cron/trash-purge`

To sync these schedules automatically with Upstash QStash:

1. Open [Upstash QStash Console](https://console.upstash.com/qstash) and copy the token and signing keys.
2. Add to `.env`:
   ```env
   CRON_SECRET="your-random-cron-secret"
   QSTASH_URL="https://qstash.upstash.io"
   QSTASH_TOKEN="your-qstash-token"
   QSTASH_CURRENT_SIGNING_KEY="sig_..."
   QSTASH_NEXT_SIGNING_KEY="sig_..."
   ```
3. Sync schedules:
   ```powershell
   npm run jobs:sync
   ```

---

## 13. Admin Bootstrap & Website Flags

```env
# Automatically promotes this email to role="admin" on signup/login
ADMIN_EMAIL="admin.finflow@yopmail.com"

# Receives visitor messages from /contact and in-app feedback
CONTACT_OWNER_EMAIL="owner@your-domain.com"

# Set to "false" to hide /pricing and redirect to /features
NEXT_PUBLIC_SHOW_PRICING="true"

# Optional privacy-friendly analytics ID (only loads after cookie consent)
NEXT_PUBLIC_ANALYTICS_ID=""
```

---

## 14. Post-Setup Verification Checklist

1. Restart `npm run dev` (or redeploy) after editing `.env` so Next.js reloads server and `NEXT_PUBLIC_*` variables.
2. Confirm `/api/health` and `/api/ready` return `200`.
3. Test **Continue with Google** on `/login` (confirms `/auth/callback` redirect URI).
4. Test **Connect Google Sheets** under **Settings → Integrations** (confirms `/api/google/callback`, Sheets/Drive APIs, and `ENCRYPTION_KEY`).
5. Trigger a password reset or feedback submission to confirm SMTP delivery.
6. Upload a small avatar/document to confirm Cloudinary or S3/Blob storage.
7. Run `npm run seed` to verify MongoDB connectivity and create the 5 local test accounts (`admin.finflow@yopmail.com` + 4 standard users, password `Test@1234`).

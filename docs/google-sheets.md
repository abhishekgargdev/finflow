# Google Sheets Integration

FinFlow connects once to a user's Google account and syncs all selected financial modules into **one** formatted Google Spreadsheet named **`FinFlow Data`**.

## Tabs Created in `FinFlow Data`

| Tab | Contents | Formatting |
| --- | --- | --- |
| **Summary** | Live `SUM`, `COUNTA`, `IF` savings-rate formulas + embedded **FinFlow Financial Overview** Column Chart | Frozen banner/header, currency & percent formats, auto-resized columns |
| **Income** | Date, Source/Title, Amount, Currency, Account, Category, Status, Tags, Notes | Bold frozen header, `yyyy-mm-dd`, currency format, auto-resize |
| **Expenses** | Date, Merchant, Amount, Currency, Account, Category, Payment Method, Tags, Notes | Bold frozen header, `yyyy-mm-dd`, currency format, auto-resize |
| **Accounts** | Account Name, Type, Currency, Opening Balance, Current Balance, Bank, Last 4, Credit Limit | Bold frozen header, currency format, auto-resize |
| **Categories** | Category Name, Type, Monthly Budget, Icon, Color | Bold frozen header, currency format, auto-resize |
| **Loans** | Direction, Counterparty, Principal, Currency, Interest Type/Rate, Start/Due Date, Status, Contact, Notes | Bold frozen header, `yyyy-mm-dd`, currency & number formats |
| **Investments** | Asset Type, Symbol, Name, Exchange, Quantity, Avg Buy Price, Invested Value, Currency, Account, Notes | Bold frozen header, currency & number formats |
| **Group Expenses** | Date, Group, Title, Amount, Currency, Split Type, Category, Notes | Bold frozen header, `yyyy-mm-dd`, currency format |
| **Budgets** | Category, Period, Monthly Limit, Alert Threshold (%) | Bold frozen header, currency & number formats |

Subsequent syncs reuse the saved `spreadsheetId` and run **clear -> 5,000-row chunked batch update** per tab (plus chart replacement on `Summary`) so repeated syncs never duplicate rows or charts.

## Least-Privilege OAuth & Security

- **Scopes (only 2)**:
  - `https://www.googleapis.com/auth/spreadsheets`
  - `https://www.googleapis.com/auth/drive.file`
- **Refresh Token Encryption**: Stored in MongoDB (`google_connections`) encrypted with **AES-256-GCM** (`src/lib/crypto.ts`) using `ENCRYPTION_KEY` (unique 96-bit random IV per record).
- **CSRF State Binding**: `GET /api/google/connect` issues a single-use random `state` bound to `userId` and a browser `httpOnly; Secure; SameSite=None` nonce cookie validated with `crypto.timingSafeEqual` in `GET /api/google/callback`.
- **Formula Injection Protection**: User-supplied text values on data tabs are prefixed with `'` if they start with `=`, `+`, `-`, `@`, tab, or CR, while intentional `Summary` formulas remain active.
- **Error Resilience**:
  - Quota / `429` / `5xx` errors retry automatically with capped exponential backoff + jitter.
  - Revoked or expired tokens (`invalid_grant` / `401`) set `status: 'token_expired'`, pause daily cron sync, and prompt the user to reconnect.
  - Rows are written in chunks of **5,000 rows**.

## API Endpoints

- `GET /api/google/status` — Returns connection state, email, spreadsheet URL, last sync summary, and preferences.
- `PATCH /api/google/status` — Updates `selectedModules` and `autoDailySync`.
- `GET /api/google/connect` — Starts Google OAuth 2.0 web server flow (`?redirect=1` redirects directly; default returns `{ authorizeUrl }`).
- `POST /api/google/connect` — Registers a live Workspace popup connection (in-memory token mode for preview).
- `GET /api/google/callback` — Completes OAuth code exchange, encrypts refresh token, persists `GoogleConnection`.
- `POST /api/google/sync` — Syncs selected tabs into `FinFlow Data` (supports stored encrypted refresh token or short-lived `X-Google-Access-Token` header).
- `POST /api/google/disconnect` — Revokes stored refresh token and disconnects FinFlow (leaves the spreadsheet intact in Drive).
- `GET / POST /api/cron/google-sheets-sync` — Daily Vercel Cron (`0 2 * * *` in `vercel.json`) authenticated via `Authorization: Bearer <CRON_SECRET>`.

---

## Google Cloud Console Setup Guide

Follow these steps to enable Google Sheets OAuth 2.0 for local development and Vercel production deployments:

### 1. Create a Google Cloud Project
1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project selector at the top left -> **New Project**.
3. Name it **FinFlow** (or select an existing project) and click **Create**.

### 2. Enable Required APIs
1. Go to **APIs & Services -> Library**.
2. Search for **Google Sheets API** and click **Enable**.
3. Search for **Google Drive API** and click **Enable** (used strictly with `drive.file` for app-created spreadsheet metadata and account email lookup).

### 3. Configure the OAuth Consent Screen
1. Go to **Google Auth Platform -> Overview** (or **APIs & Services -> OAuth consent screen**).
2. Choose **External** (or **Internal** for Google Workspace orgs) and fill in:
   - **App name**: `FinFlow`
   - **User support email**: your email address
   - **Developer contact information**: your email address
3. Under **Data Access / Scopes**, add ONLY these two scopes:
   - `https://www.googleapis.com/auth/spreadsheets`
   - `https://www.googleapis.com/auth/drive.file`
4. While the app is in **Testing** mode, add your Google account(s) under **Audience -> Test users**. (When ready for public users, submit for Google OAuth verification.)

### 4. Create OAuth 2.0 Client Credentials
1. Go to **APIs & Services -> Credentials -> + Create Credentials -> OAuth client ID**.
2. Choose **Application type: Web application** and name it `FinFlow Web`.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:3000`
   - `https://<your-finflow-domain>.vercel.app`
4. Under **Authorized redirect URIs**, add:
   - `http://localhost:3000/api/google/callback`
   - `https://<your-finflow-domain>.vercel.app/api/google/callback`
   *(If you also use Google Sign-In for FinFlow login, also keep `/auth/callback` listed.)*
5. Click **Create** and copy the **Client ID** and **Client Secret**.

### 5. Set Environment Variables (`.env.local` and Vercel Project Settings)
Generate a 32-byte encryption key:
```bash
openssl rand -hex 32
```
Then set:
```env
APP_URL="http://localhost:3000" # Set to https://<your-domain>.vercel.app in Vercel
GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-client-secret"
ENCRYPTION_KEY="64_hex_character_key_from_openssl"
CRON_SECRET="at_least_16_char_random_secret"
```
6. Redeploy on Vercel. Vercel Cron will automatically invoke `/api/cron/google-sheets-sync` daily at `02:00 UTC` with `Authorization: Bearer $CRON_SECRET`.

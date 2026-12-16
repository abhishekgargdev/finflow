# FinFlow — Personal Finance Management PWA

FinFlow is a full-stack, mobile-first **Personal Finance Management Progressive Web App (PWA)** built with Next.js App Router, strict TypeScript, MongoDB, Upstash Redis, and a provider-agnostic AI advisor. It unifies day-to-day cash flow, multi-account balances, budgets, group bill splitting, lending/borrowing, multi-asset investments, Excel/CSV & Google Sheets sync, an encrypted Document Vault, and grounded AI insights in one cohesive workspace.

---

## Features by Module

| Module | Route | Highlights |
| --- | --- | --- |
| **Public Marketing Website** | `/`, `/features`, `/how-it-works`, `/pricing`, `/about`, `/security`, `/contact`, `/faq`, `/blog`, `/changelog`, `/privacy`, `/terms`, `/cookies` | Public `(public)` route group with animated hero, feature showcase, 3-step timeline, feature-flagged pricing (`NEXT_PUBLIC_SHOW_PRICING`), rate-limited contact form with honeypot & Nodemailer alerts, double opt-in newsletter, Markdown blog + RSS feed, dynamic `/api/og` PNG cards, JSON-LD, sitemap & robots.txt. |
| **Authentication & Account Security** | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/2fa-challenge`, `/account-locked`, `/session-expired` | Single `AuthShell` split layout (`AuthBrandPanel` Live Preview + `AuthMobileHeader`), httpOnly JWT + single-use refresh rotation, Google OAuth, 2-step onboarding signup, Caps Lock & password strength meter, 6-box OTP + backup codes + 30-day device trust, sliding-window lockout countdowns, and non-destructive reset-token checks. |
| **Dashboard Command Center** | `/dashboard` | Single aggregated MongoDB `$facet` endpoint with versioned 60s Redis cache, 6 animated KPI cards, Income vs Expense & Cash Flow charts, 13-week spending heatmap, budget rings, net worth trend, upcoming dues, financial health score (0–100), and customizable widget layout. |
| **Expenses & Budgets** | `/expenses`, `/budgets` | AI natural-language smart-add bar, receipt image uploads (magic-byte verified), Redis-cached merchant category suggestions, recurring subscriptions tracker, monthly overall & category budgets with 80%/100% email alerts, and mobile swipe actions with Undo. |
| **Bills, Subscriptions & Financial Calendar** | `/bills`, `/calendar` | Track fixed/estimated recurring bills (`utility`, `rent`, `subscription`, `insurance`, `emi`, `credit_card`, `tax`, `other`), mark paid atomically (creates Expense + updates account balance in a transaction), skip/snooze cycles, track price-change history, auto-detect recurring merchants, AI unused-subscription audit, interactive Month/Week/Agenda Financial Calendar (bills, EMIs, credit cards, loan dues, salary days, SIPs) with drag-to-reschedule, and daily `/api/cron/bills` reminders via `NotificationService`. |
| **Income** | `/income` | Salary, freelance, dividend, and recurring income schedules with end-of-month clamping, 6-month trend sparkline, atomic account balance updates, bulk actions, and quick mobile keypad entry. |
| **Accounts & Transfers** | `/accounts` | Bank, credit card, wallet, cash, and investment cash accounts; credit-limit utilization & due-date reminders; atomic transfers; audited balance adjustments; ledger reconciliation; drag-to-reorder. |
| **Categories & Tags** | `/categories` | 2-level category hierarchy seeded with India defaults (19 expense + 9 income), icon/color picker, monthly budget rings, safe merge, and tag library. |
| **Group Expenses** | `/groups` | Equal, exact, percentage, and share-based splits with integer minor-unit precision, minimum-transfer `simplifyDebts()`, interactive Who-Owes-Who graph, email invites, 1-click mirror to personal expenses, and audit trail. |
| **Lending & Borrowing** | `/loans` | Personal loans lent/borrowed, none/simple/compound interest, EMI calculator & zero-drift amortization schedules, counterparty people ledger, email & WhatsApp reminders, and daily overdue detection cron. |
| **Investments** | `/investments` | Stocks, ETFs, mutual funds (AMFI/MFAPI), crypto, gold/silver, FD/RD/PPF; weighted-average cost, realized/unrealized P&L, XIRR (Newton-Raphson + bisection), watchlist, market news, loss alerts, SIP reminders, and grounded AI move explainer. |
| **Net Worth & Physical Assets** | `/net-worth` | Unified `NetWorthService` (`accounts + investments + assets − liabilities − borrowed loans`) shared with Dashboard & Reports; tracks non-market assets (`property`, `vehicle`, `gold_physical`, `jewellery`, `gadget`, `business`, `cash_hold`, `other`) with appreciation/depreciation projections, manual valuation history, linked documents, and liabilities (`home_loan`, `car_loan`, `personal_loan`, `credit_card`, `other` with Lending deduplication); monthly `NetWorthSnapshot` cron & 6-month AI valuation reminders (`/api/cron/networth`). |
| **AI Financial Advisor** | `/advisor` | Provider-agnostic router (6 rotating Gemini keys → xAI Grok → NVIDIA NIM), SSE streaming chat + floating orb, PII scrubbing, weekly insights cron, goal planner, and deterministic 5-scenario What-If Simulator. |
| **Import, Export & Backup** | `/import-export` | Styled `.xlsx` templates with user dropdown validations, 6-step animated import wizard with inline cell fixes & duplicate fingerprinting, transactional batch commit, Undo import job, streamed `.csv` / multi-sheet `.xlsx` export, and JSON backup/restore. |
| **Google Sheets Sync** | `/import-export`, `/settings` | Least-privilege OAuth (`spreadsheets` + `drive.file`), AES-256-GCM encrypted refresh tokens, single `'FinFlow Data'` workbook with 9 formatted tabs + live `Summary` formulas & chart, 5,000-row chunked batch writes, and optional daily sync cron. |
| **Reports & Analytics** | `/reports`, `/reports/share/[token]` | 10 prebuilt financial reports (Monthly, Annual, Category, Cash Flow, Net Worth, Account, Investment Performance, Loans & Lending, Group Settlement, April–March FY Tax Helper with user-flagged deductible categories), Custom Report Builder (`SavedReport`), period comparison deltas, PDF (`@react-pdf/renderer` with branded header, charts, page numbers), Excel & CSV exports, scheduled weekly/monthly PDF email delivery (`/api/cron/reports`), printable view, and expiring HMAC-signed read-only share links. |
| **Document Vault** | `/documents` | Store bank statements, invoices, receipts, insurance policies, tax filings, agreements, and ID proofs (PDF, JPG, PNG, WebP, XLSX, DOCX <= 10 MB) via FinFlow's **Unified Media Service** (Cloudinary signed direct uploads / authenticated delivery + legacy fallback), magic-byte & virus-scan checks, PDF page-1 thumbnails, inline PDF/image preview drawer, short-lived signed URLs, and email expiry reminders. |
| **Settings & Security** | `/settings` | 9 responsive tabs covering Profile (interactive crop `<AvatarUploader />`), Currency/Number/Date Preferences, Theme/Accent/Density/Motion, In-App/Email/Web Push (VAPID) notifications, daily digest & quiet hours, TOTP 2FA with QR & backup codes, active session revocation, AI preferences, Integrations, and Data controls (`<StorageUsageCard />` + export/wipe). |
| **Unified Notifications** | `/notifications` | Single `NotificationService.notify()` hub used across Budgets, Loans, Investments, AI Advisor/Goals, Groups, Documents, and Import/Export; respects per-event channel toggles, quiet hours, and daily email digest batching; animated top-bar bell with unread badge, real-time SSE stream (`/api/notifications/stream`) with polling fallback, infinite-scroll inbox, VAPID Web Push (`/api/push/subscribe`), and daily/weekly digest cron (`/api/cron/digest`). |
| **Docs & Help** | `/help` | In-app Markdown documentation viewer rendering this repository's curated architecture, API, database, AI, security, deployment, and changelog references, plus one-click **Replay Tour** and **Guided Setup** launchers. |
| **Onboarding, Demo Mode & Tour** | `/onboarding` | 8-step animated setup wizard saved in `user.onboarding` (currency/timezone, starter accounts, categories, 50/30/20 / zero-based / custom budgets, first savings goal, alerts/PWA install, Excel import or labelled `isDemo` sample data, confetti finish), auto-hiding Dashboard Getting-Started checklist, 1-click Demo Mode removal in Settings, and interactive workspace product tour. |
| **Global Search & Command Palette** | `Ctrl/Cmd + K` | Debounced live search (`GET /api/search`) across transactions, accounts, categories, loans, holdings, groups, documents, and pages; grouped keyboard navigation, persisted recent searches, and quick actions (Add Expense, Add Income, Transfer, Import). |
| **Trash & Recycle Bin** | `/trash` | Lists soft-deleted records across every FinFlow module with 30-day retention countdowns, balance-consistent transactional restore (re-applies expense, income, and transfer balance deltas atomically), permanent delete confirmation, and daily `/api/cron/trash-purge` auto-cleanup. |
| **Activity (Audit) Log** | `/activity` | Centralized `AuditService` writing `AuditLog` entries (create, update, delete, restore, login, export, import) with redacted snapshots, field-level `before → after` diffs, HMAC-hashed IP fingerprints, filterable Activity feed, and reusable per-record `RecordHistoryDrawer`. |
| **Admin Console** | `/admin`, `/admin/users`, `/admin/ai`, `/admin/jobs`, `/admin/emails`, `/admin/inbox`, `/admin/flags`, `/admin/health`, `/admin/announcements` | Owner-only `(admin)` route group guarded by `requireRole('admin')` (bootstrapped via `ADMIN_EMAIL`) with audit logging on every action and strict privacy boundaries (aggregate counts only, zero raw financial ledger access): Overview KPIs & charts, User lifecycle controls, AI usage & 6-key Gemini Redis cooldown monitor, 11 Cron job manual triggers, Email delivery logs & retry, Contact + Feedback reply inbox, Redis-cached Feature Flags, live System Health pings, and Global Announcement banners. |
| **Privacy, Hardening & Loading System** | `/settings` (Data tab), `/quick-add`, `/api/health`, `/api/ready`, `/dev/ui-states` (dev) | Self-service personal data ZIP export (JSON + Excel), JSON backup/restore, 7-day grace-period account deletion with emailed cancellation link, versioned consents, daily `/api/cron/data-retention`, suspicious-login alerts, optional Cloudflare Turnstile & Sentry, slow-query logging, complete zero-CLS skeleton/loader/toast/dialog system (`useConfirm`, `TypedConfirmDialog`, `DataBoundary`), and GitHub Actions CI + Playwright tests. |
| **Insights Studio & Custom Dashboards** | `/insights`, `/insights/new`, `/insights/[id]/edit`, `/insights/share/[token]`, `/dashboard` | No-code chart & analytics builder over 11 whitelisted FinFlow data sources (`DATA_SOURCE_REGISTRY`) with 26 chart types (Recharts, custom SVG Funnel/Waterfall/Gauge/Heatmap/Calendar/Sankey, KPI cards, sortable Tables & Pivot Tables), safe zero-eval arithmetic calculated fields, whitelisted `QueryCompiler` (`userId` + `deletedAt: null` enforced, max 5,000 groups, 8s timeout, source-tagged Redis cache invalidation), version history + restore, AI chart drafting & narrative explanation, PNG/SVG/PDF/CSV/Excel/clipboard exports, expiring signed read-only share links, multi-chart composed reports, and multi-tab custom dashboards with drag/resize Edit Mode and live chart pinning. |

---

## Screenshots

> Replace the placeholder paths below with real captures from your deployed instance (`docs/screenshots/*.png`).

| View | Desktop Preview | Mobile PWA Preview |
| --- | --- | --- |
| Dashboard Command Center | `![Dashboard Desktop](docs/screenshots/dashboard-desktop.png)` | `![Dashboard Mobile](docs/screenshots/dashboard-mobile.png)` |
| Expenses & Smart Add | `![Expenses Desktop](docs/screenshots/expenses-desktop.png)` | `![Expenses Mobile](docs/screenshots/expenses-mobile.png)` |
| Investments & XIRR | `![Investments Desktop](docs/screenshots/investments-desktop.png)` | `![Investments Mobile](docs/screenshots/investments-mobile.png)` |
| Document Vault & Preview | `![Documents Desktop](docs/screenshots/documents-desktop.png)` | `![Documents Mobile](docs/screenshots/documents-mobile.png)` |

---

## Tech Stack

- **Framework & Language**: Next.js 15+ (App Router), React 19, TypeScript (`strict: true`)
- **Styling & Motion**: Tailwind CSS v4, CSS custom property design tokens, Rubik (`next/font/google`), Motion (`motion/react`), `lucide-react`
- **Data & State**: TanStack Query v5, `react-hook-form`, Zod v4, Recharts
- **Database & Cache**: MongoDB + Mongoose (ACID transactions, compound indexes, soft deletes), Upstash Redis (`@upstash/redis`, `@upstash/ratelimit`)
- **Email & Push**: Nodemailer (HTML-escaped TypeScript templates), Web Push (`web-push` with VAPID)
- **Media & Files**: Cloudinary Node SDK (`cloudinary`) via Unified `MediaService` (`finflow/<env>/<workspaceId>/<kind>`), `@react-pdf/renderer`, `exceljs`, `@googleapis/sheets`, `@googleapis/drive`, `google-auth-library`, Vercel Blob / S3-compatible fallback
- **AI Providers**: `@google/genai` (up to 6 rotating keys), xAI Grok, NVIDIA NIM
- **PWA**: Dynamic Web App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`), offline fallback (`/offline`), install prompt

---

## Architecture Overview

```mermaid
flowchart TB
  subgraph Client["Browser / Installable PWA (Next.js Client)"]
    UI["Pages & Feature Workspaces<br/>(Dashboard, Expenses, Investments, Documents, Help)"]
    TQ["TanStack Query + Typed HTTP Client (src/lib/http.ts)"]
    SW["Service Worker (public/sw.js) & Offline Fallback"]
  end

  subgraph Server["Next.js App Router Backend (Vercel Functions)"]
    MW["Middleware (JWT Session Guard)"]
    API["Route Handlers (src/app/api/*)<br/>Wrapped by withApi(): Auth · Tenancy · RBAC · Idempotency · Rate Limit · Zod"]
    SVC["Domain Services (src/modules/*/service.ts)<br/>Transactions · Caching · EventBus · FX · Orchestration"]
    REPO["Repositories (src/modules/*/repository.ts)<br/>BaseRepository + workspaceAuditPlugin: userId/workspaceId · Soft Delete · Version"]
    AI["Provider-Agnostic AI Router (src/lib/ai/)<br/>PII Stripper · Gemini 6-Key Pool · Grok · NVIDIA"]
    STORE["Document Storage Abstraction<br/>Magic Bytes · Virus Scan · Signed URLs"]
  end

  subgraph Infra["External & Managed Infrastructure"]
    MONGO[("MongoDB Atlas<br/>ACID Transactions · Outbox · Indexes")]
    REDIS[("Upstash Redis<br/>Cache · Idempotency · Locks · Rate Limits")]
    SMTP["SMTP / Nodemailer"]
    GSHEETS["Google Sheets & Drive APIs"]
    BLOB["S3-Compatible / Vercel Blob"]
    CRON["Upstash QStash Registry + Vercel Daily Heartbeat"]
  end

  UI --> TQ --> MW --> API --> SVC
  SVC --> REPO --> MONGO
  SVC --> REDIS
  SVC --> AI
  SVC --> SMTP
  SVC --> GSHEETS
  SVC --> STORE --> BLOB
  CRON --> API
  UI -.-> SW
```

For deep-dive architectural patterns, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Folder Structure

```text
finflow/
├── docs/                       # Canonical docs (ARCHITECTURE, API, DATABASE, AI, SECURITY, DEPLOYMENT, CHANGELOG + module guides)
├── public/                     # PWA icons, service worker (sw.js), WebP manifest assets (public/images/)
├── src/
│   ├── app/                    # Next.js App Router route groups: (public), (auth), (app), (admin), plus /api/*, /sitemap.ts, /robots.ts
│   ├── components/
│   │   ├── ui/                 # Reusable primitives (Button, Input, MoneyInput, AppImage, Modal, Drawer, Select, Skeleton, Toast...)
│   │   ├── common/             # Composites (DataTable, FormField, ChartCard, StatCard, AmountText, ConfirmDialog, EmptyState...)
│   │   ├── illustrations/      # 38 themeable SVG illustrations, IllustrationFrame, and geometric domain glyphs
│   │   ├── public/             # PublicNavbar, Footer, Hero, FeatureCard, StepTimeline, FaqAccordion, PricingCard, CookieBanner...
│   │   └── layout/             # AppShell, Sidebar, TopBar, MobileBottomNav, NavIcon, RouteProgress
│   ├── config/               # Startup Zod env validation (env.ts) and centralized Navigation registry (navigation.ts)
│   ├── constants/              # Routes, error codes, message catalog, cache keys, currencies, ledger rules, tenancy, module constants
│   ├── content/                # Typed marketing content configs + Markdown blog/, changelog/, and help/ articles
│   ├── data/samples/           # Sample JSON fixtures per module
│   ├── hooks/                  # Shared client hooks (useMobile, useDebounce, usePullToRefresh...)
│   ├── lib/                    # Core infra: withApi, BaseRepository, mongoose-plugins, idempotency, concurrency, openapi, events/, jobs/, fx/money/date/i18n/feature-flags, ai/
│   ├── modules/                # Feature slices: auth, workspaces, fx, accounts, categories, income, expenses, bills, dashboard, groups, loans, investments, networth, reports, advisor, import-export, google-sheets, settings, notifications, documents, onboarding, docs, marketing, search, trash, activity, support, insights
│   ├── providers/              # QueryProvider, ThemeProvider, ToastProvider
│   └── types/                  # Shared API envelope and utility types
├── .env.example                # Complete documented environment variables template
├── vercel.json                 # Vercel Cron schedules
├── CHANGELOG.md                # Release history
└── README.md                   # Project overview & setup guide
```

---

## Environment Variables

Copy `.env.example` to `.env.local` and configure the variables needed for your deployment. All variables are validated via Zod in `src/config/env.ts`.

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `APP_URL` | Yes | Server | Public origin URL (e.g. `http://localhost:3000` or `https://finflow.vercel.app`). |
| `NODE_ENV` | Yes | Server | `development`, `test`, or `production`. |
| `MONGODB_URI` | Yes | Server | MongoDB Atlas connection string (replica set required for ACID transactions). |
| `AUTH_SECRET` | Yes (prod) | Server | `>= 32` chars secret for HS256 JWT session cookies & HMAC signed document URLs (`openssl rand -base64 32`). |
| `ENCRYPTION_KEY` | Yes (prod) | Server | 32-byte hex key for AES-256-GCM encryption of OAuth tokens & TOTP secrets (`openssl rand -hex 32`). |
| `CRON_SECRET` | Yes (prod) | Server | `>= 16` chars bearer token verified via `crypto.timingSafeEqual` on `/api/cron/*`. |
| `UPSTASH_REDIS_REST_URL` | Recommended | Server | Upstash Redis REST URL for caching, rate limiting, and AI key cooldowns. |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | Server | Upstash Redis REST bearer token. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Recommended | Server | SMTP credentials for verification, alerts, reminders, and monthly reports. |
| `GEMINI_API_KEYS` | Optional | Server | Comma-separated list of up to 6 rotating Google Gemini API keys. |
| `GEMINI_API_KEY` | Optional | Server | Fallback single Gemini API key. |
| `GROK_API_KEY` | Optional | Server | xAI Grok API key (secondary AI fallback). |
| `NVIDIA_API_KEY` | Optional | Server | NVIDIA NIM API key (tertiary AI fallback). |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Server | Google OAuth 2.0 Web Client for Google Sign-In & Google Sheets sync. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional | Server | Server-only Cloudinary credentials for signed uploads, EXIF stripping, authenticated delivery, and quota tracking (falls back to local storage when omitted). |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Optional | Client | Public Cloudinary cloud name used by `AppImage` and `buildCloudinaryPublicUrl()` for `f_auto,q_auto` public asset URLs. |
| `BLOB_READ_WRITE_TOKEN` | Optional | Server | Legacy fallback Vercel Blob token for Document Vault storage. |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Optional | Server | S3-compatible object storage (AWS S3, Cloudflare R2, Backblaze B2, MinIO) for Document Vault with native SigV4 presigned downloads. |
| `VIRUS_SCAN_WEBHOOK_URL` | Optional | Server | Optional HTTP scanner endpoint invoked on document uploads in addition to built-in signature checks. |
| `ALPHA_VANTAGE_API_KEY`, `FINNHUB_API_KEY`, `TWELVE_DATA_API_KEY`, `COINGECKO_API_KEY`, `NEWS_API_KEY` | Optional | Server | Optional market data & financial news providers for Investments. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional | Client/Server | Web Push VAPID keys (`npx web-push generate-vapid-keys`). |
| `CONTACT_OWNER_EMAIL` | Optional | Server | Owner email address notified whenever a visitor submits the `/contact` form. |
| `NEXT_PUBLIC_SHOW_PRICING` | Optional | Client/Server | Feature flag (`true`/`false`, default `true`) toggling `/pricing`; when `false`, `/pricing` redirects to `/features`. |
| `NEXT_PUBLIC_ANALYTICS_ID` | Optional | Client | Optional analytics ID gated behind explicit user consent in `CookieBanner`. |

---

## Local Setup

```bash
# 1. Match Node 22 LTS (.nvmrc) and enable pnpm
nvm use
corepack enable

# 2. Install dependencies (also installs Husky git hooks)
pnpm install

# 3. Create environment file
cp .env.example .env.local
# Edit .env.local with your MongoDB URI, AUTH_SECRET, ENCRYPTION_KEY, CRON_SECRET, etc.

# 4. Run unit & integration tests (Vitest)
pnpm test

# 5. Type-check, lint & format check
pnpm typecheck
pnpm lint
pnpm format:check

# 6. Start the development server on http://localhost:3000
pnpm dev
```

---

## MongoDB Atlas & Upstash Redis Setup

### MongoDB Atlas
1. Create a free M0 (or dedicated) cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) (Atlas clusters run as replica sets, which FinFlow uses for multi-document ACID balance transactions).
2. Under **Database Access**, create a user with `readWrite` privileges on the `finflow` database.
3. Under **Network Access**, allow your local IP and Vercel egress IPs (`0.0.0.0/0` with strong credentials or Atlas Private Endpoint).
4. Copy the SRV connection string into `MONGODB_URI`. Mongoose automatically creates all compound indexes defined across `src/modules/*/model.ts`.

### Upstash Redis
1. Create a Redis database in [Upstash Console](https://console.upstash.com/) in the region closest to your Vercel deployment.
2. Copy the **REST URL** and **REST Token** into `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. FinFlow uses Upstash for sliding-window rate limits, versioned dashboard caches, market quote TTLs, and Gemini 6-key cooldown tracking (falling back gracefully to in-memory counters in local development).

---

## Google Cloud Setup (OAuth & Google Sheets Sync)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Enable **Google Sheets API** and **Google Drive API**.
3. Configure **OAuth Consent Screen** (External or Internal) and add scopes:
   - `https://www.googleapis.com/auth/spreadsheets`
   - `https://www.googleapis.com/auth/drive.file`
4. Create **OAuth 2.0 Client ID** (Application type: **Web application**) and register Authorized Redirect URIs:
   - Local: `http://localhost:3000/api/google/callback`
   - Production: `https://<your-domain>/api/google/callback`
5. Save `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a 64-char hex `ENCRYPTION_KEY` in `.env.local` and Vercel Project Settings.

---

## Vercel Deployment Steps

1. Push the repository to GitHub/GitLab/Bitbucket and import it in [Vercel](https://vercel.com/).
2. Configure all required production environment variables (`MONGODB_URI`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, `APP_URL`, Upstash, SMTP, AI keys, S3/Blob).
3. Verify `vercel.json` is committed so Vercel automatically registers all 6 Cron Jobs and passes `Authorization: Bearer $CRON_SECRET`.
4. Deploy (`npm run build` runs automatically). Verify `/api/health` returns `{ "success": true }`.

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the full production runbook.

---

## Scheduled Jobs Registry (`src/lib/jobs/` + Upstash QStash + `vercel.json`)

Production schedules are registered centrally via `defineJob()` in `src/lib/jobs/definitions.ts` and synced to Upstash QStash via `pnpm jobs:sync` (invoking `POST /api/jobs/[name]` signed with `Upstash-Signature`). Vercel Free deploys keep a single daily heartbeat (`0 0 * * *` → `/api/cron/heartbeat`) in `vercel.json` to stay cleanly within Hobby cron limits.

| Job Name | Schedule (UTC) | Endpoint | Purpose |
| --- | --- | --- | --- |
| `heartbeat` | `0 0 * * *` | `/api/cron/heartbeat` | Daily consolidation heartbeat invoking due scheduled checks, outbox drain, and FX refresh. |
| `recurring` | `0 0 * * *` | `/api/jobs/recurring` | Idempotently generates due recurring income and expense entries and updates account balances. |
| `fx-daily-refresh` | `15 0 * * *` | `/api/jobs/fx-daily-refresh` | Fetches and caches daily FX conversion snapshots in MongoDB + Redis. |
| `bills` | `0 1 * * *` | `/api/jobs/bills` | Evaluates active bill reminder windows, flags overdue payments, and dispatches alerts. |
| `google-sheets-sync` | `0 2 * * *` | `/api/jobs/google-sheets-sync` | Syncs `'FinFlow Data'` spreadsheets for users with automatic daily Google Sheets sync enabled. |
| `trash-purge` | `30 2 * * *` | `/api/jobs/trash-purge` | Permanently purges soft-deleted records older than 30 days across all modules. |
| `loans-overdue` | `0 3 * * *` | `/api/jobs/loans-overdue` | Flags overdue loans and emails owners when repayments cross their due date. |
| `ai-weekly-insights` | `0 4 * * 1` | `/api/jobs/ai-weekly-insights` | Computes deterministic + AI weekly financial insights and monthly financial health summaries. |
| `documents-expiry` | `0 5 * * *` | `/api/jobs/documents-expiry` | Sends email reminders for documents expiring within 14 days (7-day cooldown). |
| `digest` | `0 6 * * *` | `/api/jobs/digest` | Dispatches batched daily/weekly notification email digests. |
| `reports` | `30 6 * * *` | `/api/jobs/reports` | Executes scheduled weekly/monthly PDF reports and delivers via Nodemailer. |
| `networth` | `0 7 * * *` | `/api/jobs/networth` | Captures monthly `NetWorthSnapshot` records and dispatches 6-month valuation reminders. |
| `data-retention` | `15 3 * * *` | `/api/jobs/data-retention` | Enforces grace-period account deletion and data retention policies. |
| `investments-refresh` | `0 */4 * * *` | `/api/jobs/investments-refresh` | Refreshes active holding quotes, evaluates loss thresholds, and triggers SIP due reminders. |
| `outbox-drain` | `*/5 * * * *` | `/api/jobs/outbox-drain` | Replays durable outbox domain events for crash-safe background processing. |
| `media-delete-retry` | `*/15 * * * *` | `/api/jobs/media-delete-retry` | Retries failed Cloudinary deletions queued in `BackgroundJobModel` (`media_delete`) with backoff. |
| `media-orphan-cleanup` | `0 3 * * *` | `/api/jobs/media-orphan-cleanup` | Cleans unregistered upload intents and expired temporary `import_file` uploads older than 24h. |

Long-running asynchronous tasks (`import`, `export`, `sheets_sync`, `fx_recalc`) enqueue a persistent `BackgroundJobModel` document polled via `GET /api/jobs/status/[id]`.

---

## Installing as a PWA & Offline Queue

- **Desktop (Chrome / Edge)**: Click the install icon in the address bar or click **Install FinFlow** inside the sidebar or Command Palette (`Ctrl/Cmd + K`).
- **iOS Safari**: Tap **Install on iOS** in FinFlow (or **Share → Add to Home Screen**).
- **Android Chrome**: Tap **Menu → Install app** for full-screen standalone mode, maskable 192px & 512px adaptive icons, app shortcuts (**Add Expense**, **Add Income**, **Scan Receipt**), and Web Push notifications.
- **Offline Capture & Background Sync**: While offline, you can still add income and expenses via Quick Add (`Alt+E` / `Alt+I`) or `/offline`. Entries are persisted in IndexedDB (`finflow_offline_db`), tracked in the offline status badge, and replayed automatically when connectivity returns.
- **Update Prompt**: When a new service worker deploys, FinFlow shows an interactive **"FinFlow update ready — Reload to update"** toast.

### Demo Data Seeding

Populate a realistic demo workspace (`demo@finflow.app`) across accounts, categories, income, expenses, budgets, loans, investments, goals, and documents:

```bash
MONGODB_URI="mongodb+srv://..." \
SEED_DEMO_PASSWORD="ChooseAStrongPassword1!" \
bun run seed
```

---

## API Overview

All API routes live under `/api/*`, are wrapped by `withApi()` (`src/lib/with-api.ts`), and return the uniform JSON envelope:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {
    "requestId": "uuid-v4",
    "timestamp": "2026-12-14T10:00:00.000Z"
  }
}
```

Explore every endpoint with request/response examples in [`docs/API.md`](docs/API.md), browse live OpenAPI 3.1.0 JSON at **`GET /api/docs`** in local development, or view all documentation inside the app at **`/help`**.

---

## Documentation Directory

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Layered architecture, data flows, transactions, and caching
- [`docs/API.md`](docs/API.md) & [`docs/API_GENERATED.md`](docs/API_GENERATED.md) — Complete REST & SSE endpoint reference + auto-generated route/Zod schema inventory (`pnpm docs:api`)
- [`docs/DATABASE.md`](docs/DATABASE.md) — MongoDB collections, minor-unit schemas, and indexes
- [`docs/AI.md`](docs/AI.md) — Multi-provider AI routing, 6-key rotation, PII stripping, and prompts
- [`docs/SECURITY.md`](docs/SECURITY.md) — CSP & security headers, authentication, encryption, NoSQL/CSRF guards, and dependency audit
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Vercel project settings, env groups, region alignment, MongoDB Atlas, Upstash Redis/QStash, and demo seeding
- [`docs/TESTING.md`](docs/TESTING.md) — Vitest, React Testing Library, `mongodb-memory-server`, MSW, Playwright, and CI workflows
- [`docs/IMAGES.md`](docs/IMAGES.md) — Image & Illustration system inventory, 150 KB budgets, dark/light WebP manifest, and dev gallery
- [`docs/MEDIA.md`](docs/MEDIA.md) — Unified Media Service, Cloudinary two-step signed upload flow, private authenticated delivery, and orphan cleanup jobs
- [`docs/TEST_CHECKLIST.md`](docs/TEST_CHECKLIST.md) — Module-by-module QA, PWA, responsive, and Lighthouse verification checklist
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — Versioned release history
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Contributor workflow, commitlint rules, Husky hooks, and script reference

---

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full contributor guide. In short:

1. Follow the layered architecture strictly: route handlers never touch Mongoose directly; services never touch `NextRequest`/`NextResponse`.
2. Store all money as integer minor units (paise/cents) + ISO currency code; never use floating-point currency math.
3. Add Zod schemas, sample JSON fixtures (`src/data/samples/`), and unit tests (`pnpm test`) for every non-trivial calculation.
4. Keep documentation in sync: update `README.md`, `.env.example`, the relevant file in `/docs/`, `CHANGELOG.md`, and run `pnpm docs:api`.
5. Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, and `pnpm test` before opening a pull request (enforced by Husky + GitHub Actions CI).

---

## License

MIT License — see `LICENSE` (or customize for your organization).

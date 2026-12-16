# FinFlow Changelog

All notable changes to FinFlow are documented here (synced with root `CHANGELOG.md`).

## [1.12.0] - 2026-12-16

### Added
- **Unified Media Service & Cloudinary Integration (`src/lib/cloudinary.ts`, `src/modules/media/`, `docs/MEDIA.md`)**: Centralized signed uploads (`POST /api/media/sign`, `POST /api/media/register`), private authenticated delivery + PDF page-1 thumbnails (`GET /api/media/[id]/url`), quota monitoring (`GET /api/media/usage`), retryable delete queue (`media-delete-retry`), and 24h orphan/temp cleanup (`media-orphan-cleanup`).
- **Reusable Media Components & App Integrations**: Added `<MediaUploader />`, `<AvatarUploader />`, `<ImageGallery />`, `<StorageUsageCard />`, and `<AppImage cloudinaryPublicId=... />`; integrated into Expenses, Documents, Trash, Settings, Admin Overview, Import (`import_file` auto-delete), and Blog/OG covers, backed by `tests/unit/media/` and updated docs.

## [1.11.0] - 2026-12-13

### Added
- **Cross-Cutting Architectural Foundations (`src/lib/`, `src/modules/workspaces/`, `src/modules/fx/`, `src/config/navigation.ts`)**:
  - **Workspaces, Tenancy & RBAC**: Added `WorkspaceModel` & `WorkspaceMemberModel` (`owner | editor | viewer`, `monthStartDay`, `weekStartsOn`, `financialYearStartMonth`), automatic personal workspace creation on signup/login, `workspaceAuditPlugin` + `BaseRepository` scoping queries by `workspaceId`, `can()` permission checks, and `GET/PATCH /api/workspaces/current`.
  - **API Idempotency, Optimistic Concurrency & OpenAPI**: Added 24h Redis `Idempotency-Key` replay/conflict detection in `withApi()`, `409 CONFLICT` version checking (`assertExpectedVersion`, `updateByIdWithVersion`), and dev-only OpenAPI 3.1.0 JSON at `GET /api/docs`.
  - **Domain Events & Outbox**: Added typed `EventBus` (`emitDomainEvent`, `subscribeDomainEvent`), `OutboxEventModel` crash-safe retry replay, and default subscribers (cache invalidation, audit, notifications, insights).
  - **QStash Job Registry, Heartbeat & Background Queue**: Consolidated `vercel.json` to `/api/cron/heartbeat`, synced 15 `defineJob()` schedules via `pnpm jobs:sync` to `/api/jobs/[name]` (`Upstash-Signature` + `CRON_SECRET`), and added `BackgroundJobModel` polling at `GET /api/jobs/status/[id]`.
  - **Money/FX, Ledger Rules, Timezone Ranges, Navigation, Flags & I18n**: Added `FxService` (`GET /api/fx/rates`), `LEDGER_RULES` (15 transaction kinds excluding transfers/card payments from P&L) wired into Dashboard & Reports, timezone-aware `resolveDateRange()`, centralized `src/config/navigation.ts` + `<Breadcrumbs />` + Mobile `More` drawer, unified `featureFlagService`, `MESSAGE_CATALOG`/`t()`, and 5 foundation unit/integration test suites (`tests/unit/foundations/`).

## [1.10.0] - 2026-12-10

### Added
- **Insights Studio & Multi-Dashboard Layouts (`src/modules/insights/`, `/insights`, `/dashboard`)**: No-code chart builder over 11 whitelisted FinFlow data sources (`DATA_SOURCE_REGISTRY`), 26 chart types, zero-eval calculated fields, safe `QueryCompiler`, multi-tab dashboards with live custom chart pinning, multi-chart composed reports, and expiring signed read-only share links.
- **Auth Experience Redesign & Single `AuthShell` Fix (`src/modules/auth/components/`, `src/content/auth.ts`)**: Eliminated nested `AuthSplitShell` layout collapse, removed placeholder testimonial copy, and upgraded all 8 auth flows with reusable `AuthCard`, `OtpInput`, `PasswordField`, `CountdownButton`, and `AuthIllustration`.
- **Consistent Image & Illustration System (`src/components/illustrations/`, `src/components/ui/app-image.tsx`, `src/constants/images.ts`, `docs/IMAGES.md`)**: Built 38 themeable CSS-token SVG illustrations, `IllustrationFrame`, geometric domain glyphs (`AccountBankGlyph`, `InvestmentAssetGlyph`, `AiOrbBadgeGlyph`), 13 local dark/light WebP manifest assets (`2.1 KB–13.3 KB`), `AppImage` wrapper with automatic SVG fallback, `npm run check:images` budget audit, dev-only `/dev/illustrations` gallery, and full wiring across public pages, auth, all 8 onboarding steps, system states, global search, and every module `EmptyState`.
- **Standardized Project Tooling & CI/CD (`eslint.config.mjs`, `vitest.config.mts`, `.github/`, `CONTRIBUTING.md`)**: Added `pnpm`/`.nvmrc`/`.editorconfig`/strict TypeScript config, type-aware ESLint flat config with `finflow/no-todo-verify-in-rendered`, Prettier + Tailwind plugin, Husky + `lint-staged` + `commitlint`, Vitest + RTL + `mongodb-memory-server` + MSW, Playwright desktop/mobile projects, `pnpm analyze`, `pnpm jobs:sync`, `pnpm docs:api` (`docs/API_GENERATED.md`), GitHub Actions CI & Playwright workflows, Dependabot, PR Review Pass template, and Vercel region/env-group deployment docs.

## [1.9.0] - 2026-11-28

### Added
- **Owner-Only Admin Panel (`src/app/(admin)/admin/*`, `src/modules/admin/`)**: Added `requireRole()` (`src/lib/rbac.ts`) across `middleware.ts`, `withApi()`, and `(admin)/layout.tsx`, first-admin bootstrap via `ADMIN_EMAIL`, aggregate-only privacy enforcement, and audit logging on every admin mutation.
- **9 Admin Workspaces & Guarded `/api/admin/*` Endpoints**: Built Overview, Users (inspect aggregate counts, disable/enable, force logout, resend verification, delete on request), AI Usage (provider chart, live 6-key Gemini Redis cooldowns, estimated USD cost, per-user usage), Jobs & Crons (11 allowlisted cron triggers & run log), Email Logs (sent/failed/retry), Contact & Feedback Inbox (email replies & resolve), Feature Flags (pricing page, signups, AI kill-switch, maintenance mode), System Health (MongoDB, Redis, SMTP, Gemini, Grok, NVIDIA live pings), and Global Announcements (`AnnouncementBanner` via `GET /api/announcements/active`).
- **Tests, Samples & Docs**: Added `src/data/samples/admin.json`, unit tests (`src/modules/admin/__tests__/admin.test.ts`), and synced `README.md`, `docs/API.md`, `docs/DATABASE.md`, `.env.example`, and `CHANGELOG.md`.

## [1.8.0] - 2026-11-21

### Added
- **In-App Help Center (`src/modules/support/`, `/help`, `GET /api/help/articles`, `POST /api/help/vote`)**: 12 Markdown guides in `src/content/help/` across 6 categories (Getting started, Accounts, Imports, AI, Investments, Security), live search, related articles, optimistic helpfulness voting (`HelpArticleVoteModel`), Replay Product Tour, Keyboard Shortcuts modal trigger, and preserved System Docs tab.
- **Feedback Widget (`FeedbackModal`, `POST /api/feedback`)**: Rate-limited (`FEEDBACK_HOURLY`) bug/idea/question form with optional magic-byte-verified screenshot upload (`<= 2 MB`), auto-attached current route and app version, `FeedbackModel` persistence, and HTML-escaped Nodemailer owner emails.
- **What's New Modal & App Status Footer (`WhatsNewModal`, `AppStatusFooter`, `GET /api/support/releases`)**: Version-gated What's New dialog sourced from `CHANGELOG.md` with `/changelog` link, plus an inline `AppShell` footer displaying app version, live last sync time, and real online/offline status.

## [1.7.0] - 2026-11-14

### Added
- **Global Search & Command Palette (`src/modules/search/`, `GET /api/search`)**: Live debounced search across transactions, accounts, categories/tags, loans, holdings, groups, documents, and pages, grouped keyboard navigation, persisted recent searches, and quick actions (Add Expense, Add Income, Transfer, Import).
- **Trash / Recycle Bin (`src/modules/trash/`, `/trash`)**: Cross-module listing of soft-deleted records with 30-day retention countdowns, transactional balance-consistent restore (`POST /api/trash/[entity]/[id]/restore`), permanent delete with confirmation (`DELETE /api/trash/[entity]/[id]`), and daily 30-day auto-purge cron (`/api/cron/trash-purge`).
- **Activity (Audit) Log (`src/modules/activity/`, `/activity`)**: `AuditLogModel`, `AsyncLocalStorage` request context with HMAC-SHA256 IP hashing in `withApi()`, centralized `AuditService` wired into domain services, `GET /api/activity` & `GET /api/activity/[entity]/[id]`, filterable Activity feed, and reusable `RecordHistoryDrawer` with field-level `before → after` diffs.

## [1.6.0] - 2026-11-05

### Added
- **Net Worth & Non-Market Assets (`src/modules/networth/`, `/net-worth`)**: Built `AssetModel`, `LiabilityModel` (with `linkedLoanId` Lending deduplication), and `NetWorthSnapshotModel`, plus unified `NetWorthService` (`accounts + investments + assets − liabilities − borrowed loans`) shared by the Dashboard and Reports.
- **Valuation History, Monthly Snapshots & 6-Month AI Reminders**: Added `/api/assets` CRUD, `/api/assets/[id]/valuations`, `/api/assets/[id]/ai-review` (PII-stripped checklist with `'Educational information, not financial advice.'`), `/api/liabilities` CRUD, `GET /api/networth`, `GET/POST /api/networth/history`, and `/api/cron/networth` (`0 7 * * *` UTC in `vercel.json`) dispatching 6-month valuation reminders via `NotificationService`.
- **UI & Verification**: Built animated `NetWorthHero`, dynamically imported `NetWorthStackedChart` and `NetWorthAllocationDonut`, `AssetsLiabilitiesLists`, modals, `AssetDetailDrawer`, `/net-worth` + `loading.tsx`, `src/data/samples/networth.json`, and 8 unit tests (`src/modules/networth/__tests__/networth.test.ts`).

## [1.5.0] - 2026-10-27

### Added
- **Reports & Analytics Module (`src/modules/reports/`, `/reports`)**: Built 10 prebuilt reports (`monthly_summary`, `annual_summary`, `category`, `cash_flow`, `net_worth`, `account`, `investment_performance`, `loans_lending`, `group_settlement`, and April–March FY `tax_helper` with interactive deductible-category flags plus interest & dividend totals), Custom Report Builder (`SavedReportModel` with group-by day/week/month/category/account/tag/merchant, sum/count/average metrics, filters, and chart switchers), and period comparisons (`previous_period`, `previous_year`) with delta indicators.
- **Chunked MongoDB Aggregations, Redis Caching & Multi-Format Exports**: Added 90-day chunked MongoDB pipelines (`allowDiskUse: true`), versioned Upstash Redis caching (`CACHE_KEYS.REPORT_DATA`), branded `@react-pdf/renderer` PDF exports (with validated client PNG chart capture or vector SVG fallback + dynamic page numbers), formula-safe ExcelJS `.xlsx` and RFC-4180 `.csv` exports (`POST /api/reports/export`).
- **Scheduled PDF Emails & Signed Share Links**: Added `ReportScheduleModel` + `/api/reports/schedule` + daily `/api/cron/reports` (`30 6 * * *` UTC in `vercel.json`) sending PDF attachments via Nodemailer, and `ReportShareLinkModel` + `/api/reports/share` + public read-only printable `/reports/share/[token]` view with expiring HS256 JWT tokens and owner revocation.
- **Tests, Samples & Container Stability**: Added unit tests (`src/modules/reports/__tests__/reports.test.ts`), sample fixture (`src/data/samples/reports.json`), and `bunfig.toml` (`networkConcurrency = 8`) for reliable cold-start installs.

## [1.4.0] - 2026-10-16

### Added
- **Bills & Subscriptions Module (`src/modules/bills/`, `/bills`)**: Added `BillModel` (with `priceHistory[]` and one-off `dueDateOverrides[]`) and `BillPaymentModel` (with unique partial `{ userId, billId, dueDateKey }` idempotency index), atomic `POST /api/bills/[id]/pay` (creates linked `Expense` and updates `Account.currentBalance` inside a MongoDB transaction), `POST /api/bills/[id]/skip` (skip or snooze 1–30 days), monthly/yearly subscription totals, due-soon timeline with overdue badge, recurring merchant detection, and deterministic + AI unused-subscription audit (`GET /api/bills/insights`).
- **Interactive Financial Calendar (`/calendar`, `GET/PATCH /api/calendar`)**: Built Month, Week, and mobile-first Agenda views aggregating color-coded Bills, Subscriptions, EMIs, Credit-Card due dates, Loan due dates, Salary/recurring income days, and active SIPs, with click-to-open detail drawer and drag-to-reschedule (plus accessible date picker) for one-off bill due dates.
- **Automated Reminders Cron & Tests**: Added `CRON_SECRET`-verified `/api/cron/bills` (`0 1 * * *` UTC in `vercel.json`) dispatching reminders and overdue alerts exclusively via `NotificationService.notify()`, unit tests (`src/modules/bills/__tests__/bills.test.ts`), and sample fixture (`src/data/samples/bills.json`).

## [1.3.0] - 2026-10-06

### Added
- **Unified Notifications Hub (`src/modules/notifications/`, `/notifications`)**: Added `NotificationModel` (with unique partial `{ userId, dedupeKey }` deduplication index), `NotificationService.notify(userId, payload)` channel fan-out (in-app, Nodemailer HTML email, VAPID Web Push) respecting user channel toggles, quiet hours, and `emailDigestMode` (`instant | daily_digest`), plus `GET /api/notifications`, `PATCH/DELETE /api/notifications/[id]`, `POST /api/notifications/read-all`, real-time SSE `GET /api/notifications/stream`, `GET/POST/DELETE /api/push/subscribe`, and `/api/cron/digest` (daily digest & weekly summary in `vercel.json`).
- **Top-Bar Bell, Full Inbox & Push UX**: Replaced top-bar placeholder notifications with animated `NotificationBell` (unread badge, dropdown preview, SSE + polling fallback), built `/notifications` with tabs (`All`, `Unread`, type filters), severity & search filters, mark read/unread, mark all read, delete, and infinite scroll, upgraded `public/sw.js` push/click handlers, and added Email Delivery Cadence + always-available **Send test notification** in **Settings → Notifications**.
- **Cross-Module Refactor**: Routed alerts in Budgets (`expenses/service.ts`), Loans (`loans/service.ts`), Investments (`investments/service.ts`), AI Insights & Goals (`advisor/service.ts`), Groups (`groups/service.ts`), Documents (`documents/service.ts`), Import/Export (`import-export/service.ts`), and Settings (`settings/service.ts`) through `NotificationService.notify()`, backed by unit tests (`src/modules/notifications/__tests__/notifications.test.ts`).

## [1.2.0] - 2026-09-26

### Added
- **8-Step Onboarding Wizard & Re-Onboarding Safety (`/onboarding`, `GET/PATCH /api/onboarding`)**: Added `user.onboarding` state with progress bar, skip & resume later, regional setup, starter accounts, categories, `50/30/20` / `zero_based` / `custom` budget calculator, first savings goal, notifications & PWA install, Excel import or Demo Mode, confetti finish, and direct post-email-verification flow.
- **Demo Mode (`POST/DELETE /api/onboarding/demo`)**: Added `isDemo` flags + indexes across core models so clearly labelled `[Demo]` sample data loads transactionally and clears in one click from **Settings → Data** without affecting real data.
- **Dashboard Getting-Started Checklist & Interactive Product Tour**: Added 6-milestone auto-hiding checklist card on `/dashboard` and spotlight tooltip tour with `Skip` and **Replay Tour** in `/help`, backed by unit tests (`src/modules/onboarding/__tests__/onboarding.test.ts`).

## [1.1.0] - 2026-09-14

### Added
- **Route Groups & Middleware**: Organized the app into `(public)`, `(auth)`, `(app)` (with dashboard at `/dashboard`), and role-guarded `(admin)` (`/admin`) route groups with `?next=<path>` post-login return and guest-only redirects.
- **Public Marketing Website**: Built all Server Component marketing pages (`/`, `/features`, `/how-it-works`, feature-flagged `/pricing`, `/about`, `/security`, `/contact`, searchable `/faq`, Markdown `/blog` + RSS feed, `/changelog`, `/privacy`, `/terms`, `/cookies`, `/newsletter/confirm`, `/newsletter/unsubscribe`), config-driven `src/content/*`, reusable `src/components/public/*`, `/2fa-challenge`, and upgraded futuristic 404/500/offline screens.
- **Contact, Double Opt-In Newsletter & SEO**: Added `ContactMessageModel`, `SubscriberModel`, `/api/contact` (Zod + honeypot + Upstash 3/hr/IP + Nodemailer), `/api/newsletter/{subscribe,confirm,unsubscribe}`, `/api/admin/overview`, `/api/og` PNG cards, `sitemap.ts`, `robots.ts`, `Organization`/`WebApplication`/`FAQPage` JSON-LD, `CookieBanner`, and unit tests.

## [1.0.0] - 2026-09-02

### Added & Finalized
- **PWA & Offline Queue**: Added `pwa-maskable-192x192.png` alongside `pwa-maskable-512x512.png`, added the `Scan Receipt` manifest shortcut, upgraded `public/sw.js` (`finflow-v2`) with app-shell precaching, cache-first static assets/fonts, network-first dashboard API, stale-while-revalidate GET API caching (with logout cache purge), interactive update-available reload toast, and Background Sync (`finflow-offline-queue`). Built typed IndexedDB offline queue (`src/lib/offline-queue.ts`, `src/hooks/use-offline-queue.ts`), wired `QuickAddDrawer` and `/offline` page to capture income/expenses offline with pending badge & queue modal.
- **Polish, Command Palette & A11y**: Built keyboard-first Command Palette (`Ctrl/Cmd+K`) with navigation & quick actions, `KeyboardShortcutsModal` (`?`, `Alt+E`, `Alt+I`), `Skip to main content` link, 44px mobile touch targets, and root `src/app/global-error.tsx`.
- **Performance**: Converted all 6 dashboard Recharts chart widgets and portfolio `AllocationCharts` to `next/dynamic(..., { ssr: false })` with skeleton loaders; enabled AVIF/WebP image formats in `next.config.ts`.
- **Security Hardening**: Added CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `poweredByHeader: false` in `next.config.ts`; added `src/lib/sanitize.ts` and NoSQL operator rejection in `withApi()`; enforced cookie-aware CSRF origin checks on all cookie mutations; expanded `src/lib/logger.ts` secret redaction & pattern scrubbing; documented `bun audit --prod` findings in `docs/SECURITY.md`.
- **Deployment & QA**: Added idempotent CLI demo seed script (`scripts/seed.ts`, `bun run seed`), unit tests (`src/lib/__tests__/finalization.test.ts`), expanded Vercel env/Atlas/Upstash runbook (`docs/DEPLOYMENT.md`), and published module-by-module QA checklist (`docs/TEST_CHECKLIST.md`, wired into `/help`).

## [0.14.0] - 2026-08-19

### Added
- Built the **Documents module (`src/modules/documents/`, `/documents`)** with `DocumentModel`, S3-compatible (pure Node SigV4) / Vercel Blob / sandboxed local FS storage abstraction, magic-byte validation (`PDF`, `JPG`, `PNG`, `XLSX`, `DOCX <= 10 MB`), virus-scan hook (EICAR guard + optional `VIRUS_SCAN_WEBHOOK_URL`), 10-minute signed download URLs, inline PDF/image preview drawer, animated grid/list toggle, drag-and-drop upload with progress bar, and daily email expiry reminder cron (`/api/cron/documents-expiry`).
- Authored comprehensive `README.md` and canonical `/docs/` suite (`ARCHITECTURE.md`, `API.md`, `DATABASE.md`, `AI.md`, `SECURITY.md`, `DEPLOYMENT.md`, `documents.md`, `CHANGELOG.md`).
- Added the in-app **Docs & Help** Markdown viewer (`/help`) backed by a strict slug allowlist and safe `react-markdown` + `remark-gfm` rendering.
- Added unit tests (`src/modules/documents/__tests__/documents.test.ts`) and sample fixture (`src/data/samples/documents.sample.json`).

## [0.13.0] - 2026-08-04

### Added
- Built the 9-tab **Settings module** (`UserSettingsModel`, `PushSubscriptionModel`, TOTP 2FA with QR & backup codes, VAPID Web Push, session revocation, accent themes/density/motion, AI preferences, data wipe, and password-verified account deletion).

## [0.12.0] - 2026-07-20

### Added
- Built **Google Sheets Integration** (`GoogleConnectionModel`, AES-256-GCM encrypted OAuth refresh tokens, single `'FinFlow Data'` workbook with 9 formatted tabs + formulas & chart, 5,000-row batch writes, and daily cron sync).

## [0.11.0] - 2026-07-06

### Added
- Built **Import/Export & Backup** (`exceljs` styled templates with user dropdowns, 6-step animated import wizard with Zod cell validation & duplicate detection, batched transactional commits, Undo import jobs, streamed `.csv`/`.xlsx` exports, and JSON backup/restore).

## [0.10.0] - 2026-06-22

### Added
- Built **AI Financial Advisor** (`src/lib/ai/` 6-key Gemini rotation + Grok + NVIDIA fallback, PII stripping, SSE streaming chat, floating orb, weekly insights cron, goal planner, and 5-scenario What-If Simulator).

## [0.9.0] - 2026-06-08

### Added
- Built **Investments** (multi-asset holdings, XIRR, weighted-average P&L, market data adapters with Redis TTLs, watchlist, news, loss alerts, SIP reminders, and grounded AI move explainer).

## [0.8.0] - 2026-05-24

### Added
- Built **Lending & Borrowing** (`LoanModel`, `LoanPaymentModel`, interest/EMI amortization schedules, people ledger, WhatsApp & email reminders, and daily overdue cron).

## [0.7.0] - 2026-05-10

### Added
- Built **Group Expenses** (equal/exact/percentage/shares splits, `simplifyDebts()`, interactive Who-Owes-Who graph, email invites, 1-click mirror to personal expenses, and audit trail).

## [0.6.0] - 2026-04-26

### Added
- Built **Dashboard Command Center** (single `$facet` endpoint, versioned 60s Redis cache, 15 customizable widgets, spending heatmap, net worth trend, and Financial Health Score gauge).

## [0.5.0] - 2026-04-12

### Added
- Built **Expenses & Budgets** (AI smart-add bar, receipt uploads, subscriptions, merchant category auto-suggest, monthly budgets with 80%/100% email alerts).

## [0.4.0] - 2026-03-29

### Added
- Built **Income** (atomic balance updates, recurring schedules with idempotency, 6-month sparkline, mobile swipe cards & quick keypad).

## [0.3.0] - 2026-03-18

### Added
- Built **Accounts & Transfers** (multi-account net worth, credit card utilization, atomic transfers, audited balance adjustments, ledger reconciliation).

## [0.2.0] - 2026-03-07

### Added
- Built **Categories & Tags** (2-level category hierarchy, India default seed list, budget rings, safe category merge).

## [0.1.0] - 2026-02-28

### Added
- Established FinFlow layered Next.js App Router foundation, MongoDB/Upstash/Nodemailer infra, Tailwind v4 dark-first design system, UI primitive & composite libraries, and PWA shell.


### 1.9.0 Hardening & Loading System Update
- Added `src/modules/privacy/` (ZIP JSON+Excel personal data export, JSON backup & restore, 7-day grace-period account deletion with email cancellation, versioned policy/cookie consents, `/api/cron/data-retention`), `/api/ready`, suspicious-login alerts, optional Turnstile & Sentry, Mongoose slow-query logging, `scripts/security-audit.mjs`, `scripts/bundle-report.mjs`, unit/integration/Playwright tests, and `.github/workflows/ci.yml`.
- Built complete Loading, Feedback & Dialog system (`BrandLoader`, `RouteProgressProvider`, `PageTransition`, 17-component skeleton library + `skeletonRegistry` across all 63 routes, `<DataBoundary>`, `useDelayedLoading`, `useConfirm()`, `TypedConfirmDialog`, `useUnsavedChangesGuard`, `Popover`, `DropdownMenu`, `Sheet`, drag-to-dismiss `Drawer`, `toast.promise()`, `@modal/(.)quick-add`, and `/dev/ui-states`).

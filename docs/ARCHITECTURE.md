# FinFlow System Architecture

FinFlow follows a strict, modular, layered architecture inside a single Next.js App Router codebase. Every feature lives under `src/modules/<module>/`, while cross-cutting infrastructure lives under `src/lib/`, `src/config/`, and `src/constants/`.

---

## 1. Layered Request Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant Browser as Client (React + TanStack Query)
  participant HTTP as src/lib/http.ts
  participant MW as src/middleware.ts
  participant Route as src/app/api/**/route.ts
  participant Wrapper as withApi()
  participant Service as src/modules/*/service.ts
  participant Repo as src/modules/*/repository.ts
  participant DB as MongoDB / Upstash Redis

  Browser->>HTTP: useQuery / useMutation
  HTTP->>MW: Cookie-authenticated request + X-Requested-With
  MW->>Route: Forward request
  Route->>Wrapper: Execute auth, CSRF, rate-limit, Zod validation
  Wrapper->>Service: Pass validated DTO + ctx.user.id
  Service->>Repo: Scoped DB queries / ACID transaction
  Repo->>DB: Query with { userId, deletedAt: null }
  DB-->>Repo: Result
  Repo-->>Service: Lean domain objects
  Service->>DB: Cache update / invalidation (Redis)
  Service-->>Route: Serialized DTO
  Route-->>Browser: { success, data, error, meta }
```

### Strict Layer Boundaries

| Layer | Location | Responsibilities | Strictly Forbidden |
| --- | --- | --- | --- |
| **Route Handler** | `src/app/api/**/route.ts` | Parse request, delegate validation to `withApi()`, call one service method, return `apiSuccess()` or streamed response. | Business logic, Mongoose calls, balance math, direct Redis calls. |
| **Service Layer** | `src/modules/<m>/service.ts` | Orchestration, MongoDB transactions, Redis caching/invalidation, AI calls, email/push dispatch, DTO mapping. | Importing `NextRequest` / `NextResponse` or reading cookies/headers directly. |
| **Repository Layer** | `src/modules/<m>/repository.ts` | All Mongoose queries & aggregations; extends `BaseRepository<TDoc>` for mandatory `userId` scoping, soft deletes, bounded pagination, and sort allowlists. | HTTP status codes, UI formatting, business decisions. |
| **Pure Calculations** | `src/modules/<m>/calculations.ts` | Deterministic minor-unit math (splits, debt simplification, interest/EMI, XIRR, P&L, budget thresholds, expiry classification). | I/O, network calls, database queries. |
| **Schemas & Types** | `src/modules/<m>/schema.ts` | Zod input/query schemas and DTO TypeScript interfaces inferred from Zod. | Server-only imports (safe for both Client & Server Components). |
| **Client Hooks & UI** | `src/modules/<m>/hooks.ts`, `components/` | TanStack Query hooks via `src/lib/http.ts`, optimistic updates, presentational components under 250 lines. | Direct `fetch()`, hardcoded hex colors, business math duplicating server rules. |

---

## 2. Financial Integrity Architecture

### Integer Minor Units
- Every monetary figure is persisted as an **integer in minor units** (e.g., `₹1,250.50` is stored as `125050` with `currency: 'INR'`).
- Floating-point arithmetic is prohibited for money. Formatting happens exclusively at the UI boundary via `src/lib/money.ts` and `<AmountText />`.

### Atomic Balance Transactions
- Every operation that mutates balances — creating/updating/deleting income or expenses, inter-account transfers, balance adjustments, loan repayments synced to personal ledgers, investment buy/sell trades, bulk import commits, and import job undos — executes inside a **MongoDB multi-document ACID transaction** (`withTransaction()` in `src/lib/mongoose.ts`).
- Recurring cron generations use unique partial indexes (`idempotencyKey`) so retries never double-credit or double-debit an account.

### Soft Delete & Tenant Scoping
- `BaseRepository` injects `{ userId, deletedAt: null }` on every query. `userId` is always extracted from the verified httpOnly JWT session cookie (`ctx.user.id`), never from request bodies or query strings.
- Financial records and documents are soft-deleted (`deletedAt = new Date()`) so destructive actions support immediate **Undo** and preserve audit trails.

---

## 3. Caching & Performance Strategy

```mermaid
flowchart LR
  Write["Any Financial Write<br/>(Income, Expense, Transfer, Loan, Investment)"] --> Invalidate["Redis INCR dashboard:ver:<userId><br/>+ DEL module summary keys"]
  Read["GET /api/dashboard?range=30d"] --> Check{"Redis HIT?<br/>dashboard:v<N>:<userId>:30d"}
  Check -- Yes --> Fast["Return cached JSON (<15ms)"]
  Check -- No --> Facet["MongoDB $facet Aggregations"] --> Store["SETEX 60s"] --> Fast
```

- **O(1) Multi-Range Dashboard Invalidation**: Instead of scanning Redis keys with `KEYS *`, dashboard cache keys embed a per-user monotonic version (`finflow:dashboard:v<version>:<userId>:<range>`). Any financial write bumps the version counter, instantly invalidating all date-range views.
- **Market Data TTLs**: Live quotes (60s), precious metals (5m), AMFI mutual fund NAVs (6h), chart history (15m), news (30m), FX rates (1h), with `PriceSnapshot` MongoDB fallback when upstream APIs are rate-limited.
- **Server External Packages**: Heavy Node-only libraries (`exceljs`, `@googleapis/sheets`, `@googleapis/drive`, `mongoose`, `nodemailer`, `web-push`, `qrcode`, `bcryptjs`) are listed in `next.config.ts` `serverExternalPackages` to keep client bundles lean and cold starts fast.

---

## 4. Unified Media Service & Document Vault Storage Architecture

- **Centralized Media Layer (`src/lib/cloudinary.ts`, `src/lib/cloudinary-url.ts`, `src/modules/media/`)**: All uploads (profile avatars, expense receipts, vault documents, blog/OG editorial images, and temporary CSV/XLSX imports) route exclusively through `mediaService` under workspace-scoped folders (`finflow/<env>/<workspaceId>/<kind>`). No other module imports the Cloudinary SDK directly.
- **Two-Step Signed Direct Upload**:
  1. `POST /api/media/sign` verifies RBAC (`adminOnly` for `blog_cover`/`og_image`), format, and byte limits (`5 MB` avatars/OG/imports, `10 MB` receipts/documents/blog covers) and issues signed Cloudinary params without ever sending `CLOUDINARY_API_SECRET` to the client.
  2. `POST /api/media/register` enforces workspace folder ownership (`finflow/<env>/<workspaceId>/<kind>/*`), verifies canonical metadata against Cloudinary Admin API, records the `Media` document, and emits `media.uploaded`.
- **Delivery & Privacy**: Public assets (`avatar`, `blog_cover`, `og_image`) resolve via `f_auto,q_auto,fl_strip_profile` responsive URLs; private assets (`receipt`, `document`, `import_file`) enforce `authenticated` delivery and short-lived signed URLs (`GET /api/media/[id]/url`), including `pg_1,f_jpg` PDF thumbnails.
- **Resilient Deletion & Orphan Cleanup**: Failed Cloudinary deletions enqueue `BackgroundJobModel` (`media_delete`) retries via `/api/jobs/media-delete-retry`, while abandoned intents and temporary `import_file` assets older than 24h are swept by `/api/jobs/media-orphan-cleanup`.
- **Legacy Document Vault Compatibility**: Vault uploads also run `validateAndScanDocumentUpload()` (`src/modules/documents/storage.ts`, including magic-byte verification and malware signature/webhook scanning), while older pre-migration `storageKey` documents remain readable via S3 SigV4 / Vercel Blob / local fallback.

---

## 5. UI, Loading & Feedback System

- **Branded Splash & Navigation**: First-load splash loader (`>= 400ms` fade-out) + top route progress bar on navigation.
- **Streaming & Skeletons**: Every route provides a matching `loading.tsx` skeleton; dashboard widgets are wrapped in individual `Suspense` and `ErrorBoundary` containers.
- **Four Explicit Data States**: Loading (dimension-matched skeleton), Empty (`EmptyState` with CTA), Error (`ErrorState` with retry), and Success.
- **PWA & Offline**: `public/sw.js` caches the app shell, handles incoming Web Push notifications, and falls back gracefully to `/offline`.

---

## 6. App Router Route Groups & Edge Middleware

FinFlow cleanly separates public marketing, authentication, logged-in personal finance workspaces, and admin pages using four Next.js App Router route groups:

| Route Group | Paths | Layout | Access Rule (`src/middleware.ts`) |
| --- | --- | --- | --- |
| `(public)` | `/`, `/features`, `/how-it-works`, `/pricing`, `/about`, `/security`, `/contact`, `/faq`, `/blog`, `/changelog`, `/privacy`, `/terms`, `/cookies`, `/newsletter/*` | `PublicNavbar` + `Footer` + `CookieBanner` | Open to all visitors; navbar swaps **Get started** for **Dashboard** when a valid session cookie is present. |
| `(auth)` | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/2fa-challenge`, `/account-locked`, `/session-expired`, `/auth/callback` | Single `AuthShell` split layout (`AuthBrandPanel` on `lg+`, `AuthMobileHeader` on mobile) | Signed-in users visiting `/login` or `/signup` are automatically redirected to `/dashboard`. |
| `(app)` | `/dashboard`, `/accounts`, `/advisor`, `/budgets`, `/categories`, `/documents`, `/expenses`, `/groups`, `/help`, `/import-export`, `/income`, `/investments`, `/loans`, `/reports`, `/settings`, `/transactions` | Full `AppShell` (sidebar, top bar, mobile nav, quick-add drawer, floating AI orb, command palette) | Unauthenticated requests redirect to `/login?next=<encoded path>` and return to the original path after login. |
| `(admin)` | `/admin` | Minimal admin header + role check | Requires signed-in session with `role === 'admin'`; non-admin users redirect to `/dashboard`. |



---

## Loading and Feedback Conventions

All loading indicators, skeletons, overlays, toasts, and confirmation dialogs are centralized and reusable. Feature modules must never build ad-hoc spinners, custom `window.confirm`/`window.alert` calls, or raw `fetch()` calls.

### 1. Page Loaders & Transitions (`src/components/loaders/`)
- **`BrandLoader`**: Mounted once in `AppProviders`. Displays logo + animated gradient ring + tagline for at least `400ms` once per browser session (`sessionStorage` key `finflow:brand-loader-seen`), fading cleanly on hydration.
- **`RouteProgressProvider`**: Slim gradient top bar reacting automatically to internal link clicks, Next.js `usePathname`/`useSearchParams` transitions, mutations running longer than `450ms`, and manual `useRouteProgress().start()/done()`.
- **`PageTransition`**: 200ms fade + slide wrapper (`motion/react`) mounted in `(app)` and `(public)` layouts; disabled automatically under `prefers-reduced-motion`.
- **Route `loading.tsx`**: Every route segment across `(public)`, `(auth)`, `(app)`, `(admin)`, and `/offline` exports a one-line zero-CLS skeleton from `skeletonRegistry` (`src/components/skeletons/registry.tsx`).

### 2. Skeleton Library & `<DataBoundary>` (`src/components/skeletons/`)
- CSS-variable shimmer `Skeleton` (`--ff-shimmer-base`, `--ff-shimmer-highlight`) with 8 variants (`text`, `title`, `avatar`, `circle`, `rect`, `button`, `badge`, `chart`).
- 17 composed skeletons matching exact component geometry (`StatCardSkeleton`, `ChartCardSkeleton` bar/line/donut, `TableSkeleton` desktop + mobile cards, `DataTableSkeleton`, `CardGridSkeleton`, `ListItemSkeleton`, `AccountCardSkeleton`, `FormSkeleton`, `DetailPageSkeleton`, `DashboardSkeleton`, `CalendarSkeleton`, `TimelineSkeleton`, `ChatSkeleton`, `SettingsSkeleton`, `HeroSkeleton`, `ArticleSkeleton`, `ProfileSkeleton`).
- **`<DataBoundary>` + `useDelayedLoading(150ms delay, 300ms min)`**: Standardizes the 4 states (loading skeleton -> error with Retry + Report problem -> empty -> success) with `aria-busy` and `aria-live`.
- **`LazyRender` & `VirtualizedList`**: Below-the-fold charts use `LazyRender` (`IntersectionObserver` + reserved `minHeight` + skeleton); large 200+ item lists use `VirtualizedList`.

### 3. Dialogs, Overlays & Toasts
- **`ConfirmProvider` + `useConfirm()`**: Promise-based `alertdialog` with focus trap, Escape cancellation, focus restoration, async loading spinner + inline error display, and optional `consequences[]`.
- **`TypedConfirmDialog` (`confirmTyped`)**: High-friction exact-phrase guard (`DELETE`, `WIPE`, `RESTORE`) for irreversible actions.
- **`useUnsavedChangesGuard(isDirty)`**: Guards `beforeunload` and modal/drawer dismissal via `useConfirm()`.
- **Overlays**: `Modal`, `Drawer` (mobile drag-to-dismiss), `Sheet` (filter/bottom sheet), `Popover`, `DropdownMenu`, plus intercepting parallel route `@modal/(.)quick-add` + standalone `/quick-add`.
- **Toasts (`ToastProvider`)**: Supports `success`, `error`, `warning`, `info`, `loading`, `toast.promise()`, deduplication, max 4 visible, swipe-to-dismiss, and Undo/Retry/View actions.
- **Dev Gallery**: Inspect every state interactively at `/dev/ui-states` in non-production builds.

---

## Insights Studio & Custom Dashboards Architecture

- **Registry-Whitelisted Query Engine (`src/constants/insights.ts`, `src/modules/insights/query-compiler.ts`)**: All 11 data sources, dimensions, metrics, aggregations, and filter operators are strictly whitelisted in `DATA_SOURCE_REGISTRY`. `QueryCompiler` maps only registry keys into MongoDB aggregation pipelines, always placing `{ userId, deletedAt: null }` as the first `$match` stage (including inside `$unionWith` branches), capping groups at `5,000`, and enforcing an `8,000ms` `maxTimeMS`.
- **Zero-Eval Calculated Fields (`src/modules/insights/expression-parser.ts`)**: User formulas (e.g., `(income - expenses) / income * 100`) are tokenized and parsed into a bounded recursive-descent AST supporting only arithmetic operators, parentheses, and safe math helpers (`abs`, `min`, `max`, `round`, `floor`, `ceil`, `safe_div`).
- **Source-Tagged Redis Caching (`src/lib/redis.ts`)**: Query results are cached by `(userId, sourceVersion, definitionHash, dateRange)`. Any write calling `cacheDelete()` on an underlying module cache automatically increments that source's version key (`finflow:insights:srcver:<userId>:<source>`), keeping pinned dashboard charts and library previews fresh without full-cache flushes.
- **Universal 26-Type `ChartRenderer` (`src/modules/insights/components/charts/`)**: Shared across the Chart Builder, Library thumbnails (`LazyRender`), Full-Screen Viewer, public `/insights/share/[token]` view, and pinned Dashboard widgets (`CustomChartWidget`), with interactive legend toggling, reduced-motion compliance, point-click drill-down, and an accessible Data Table toggle.
- **Multi-Dashboard Layouts (`src/modules/insights/layout-reducer.ts`, `src/modules/dashboard/components/dashboard-workspace.tsx`)**: Unifies FinFlow's built-in dashboard widgets and pinned custom charts into one responsive 12-column grid with Edit Mode drag/resize, multi-tab layouts, per-widget date-range inheritance (`inherit | fixed`), and a mobile 12-widget viewport cap.

---

## Cross-Cutting Architectural Foundations

Every FinFlow business module builds on 9 shared core infrastructure primitives:

1. **Workspaces, Tenancy & RBAC (`src/modules/workspaces/`, `src/lib/rbac.ts`, `src/lib/mongoose-plugins.ts`, `src/lib/base-repository.ts`)**:
   - Every user receives an auto-provisioned personal `Workspace` and `WorkspaceMember` (`owner | editor | viewer`) on signup/login, carrying `baseCurrency`, `timezone`, `monthStartDay`, `weekStartsOn`, and `financialYearStartMonth` (default `4` / April).
   - `getRequestContext()` exposes `{ userId, workspaceId, role }` via `AsyncLocalStorage`, enforced by `workspaceAuditPlugin` (adds `workspaceId`, `createdBy`, `updatedBy`, `deletedAt`, `version` and rejects unscoped queries) and `BaseRepository`.
   - `can(role, action, resource)` / `assertCan()` enforce granular workspace permissions inside `withApi()`.
2. **API Infrastructure, Idempotency & OpenAPI (`src/lib/with-api.ts`, `src/lib/idempotency.ts`, `src/lib/concurrency.ts`, `src/lib/openapi.ts`)**:
   - `withApi()` supports `requireAuth`, `requireRole`, `permission`, `rateLimit`, `idempotent` (24h Redis response caching keyed by `Idempotency-Key` + SHA-256 payload check returning `409 CONFLICT` on mismatch), `bodySchema`, `querySchema`, and `paramsSchema`.
   - Optimistic concurrency mutations validate `expectedVersion` and return `409 CONFLICT` with `currentDocument` via `updateByIdWithVersion()` / `assertExpectedVersion()`.
   - `GET /api/docs` serves auto-generated OpenAPI 3.1.0 JSON derived from Zod schemas (`z.toJSONSchema`) in non-production environments (returns `404` in production).
3. **Typed Domain EventBus & Crash-Safe Outbox (`src/lib/events/`)**:
   - In-process `emitDomainEvent` / `subscribeDomainEvent` across module lifecycle events (`transaction.created`, `workspace.updated`, `fx.rates.updated`, `holding.updated`, `loan.payment.recorded`, `budget.threshold.crossed`, `import.completed`, etc.) with default cache-invalidation, audit, notification, and insights subscribers.
   - `OutboxEventModel` + `drainOutboxEvents()` persist critical events prior to dispatch so failed or interrupted executions retry with exponential backoff.
4. **Upstash QStash Jobs Registry & Background Queue (`src/lib/jobs/`, `vercel.json`, `scripts/sync-jobs.ts`)**:
   - Declarative `defineJob()` registry covering all 15 background/scheduled jobs, triggered via `/api/jobs/[name]` (verifying `Upstash-Signature` JWTs or `CRON_SECRET`) or consolidated daily Vercel heartbeat (`/api/cron/heartbeat`), guarded by Redis distributed locks (`JobRunModel` telemetry).
   - Asynchronous tasks (`import`, `export`, `sheets_sync`, `fx_recalc`) run via `BackgroundJobModel` polled at `GET /api/jobs/status/[id]`.
5. **Currency Registry & Multi-Currency FX (`src/lib/money.ts`, `src/modules/fx/`)**:
   - Minor-unit currency configs (`en-IN` lakh/crore grouping, exact `convertMinorWithRate()` across varying minor digits like JPY/INR/USD), historical UTC-date `FxRateModel` + Redis lookup, daily refresh job, and `GET /api/fx/rates`.
6. **Declarative Ledger Semantics (`src/constants/ledger.ts`)**:
   - `LEDGER_RULES` defines accounting behavior for all 15 transaction kinds (`income`, `expense`, `transfer`, `card_payment`, loans, investments, dividend, interest, settlement, fee, adjustment), guaranteeing internal transfers and credit-card settlements never inflate income or expenses in `Dashboard` and `Reports`.
7. **Timezone-Aware Period Resolution (`src/lib/date.ts`)**:
   - `resolveDateRange()` computes exact UTC `[fromUtc, toUtc]` boundaries and `previous_period` / `same_period_last_year` comparisons in the workspace's IANA timezone, honoring `monthStartDay`, `weekStartsOn`, and `financialYearStartMonth`.
8. **Central Navigation & Unified Feature Flags (`src/config/navigation.ts`, `src/components/layout/`, `src/lib/feature-flags.ts`)**:
   - Single source of truth driving desktop `Sidebar`, `MobileBottomBar` (with accessible `More` drawer), `CommandPalette`, global search pages, and dynamic `Breadcrumbs`, filtered by `can()` permissions and `featureFlagService`.
9. **Central Message Catalog & I18n (`src/constants/messages.ts`, `src/lib/i18n.ts`, `src/lib/errors.ts`)**:
   - Typed `MESSAGE_CATALOG`, `t()`, `formatMessage()`, and `getLocalizedErrorMessage()` wired into `AppError` subclasses for consistent localization readiness.



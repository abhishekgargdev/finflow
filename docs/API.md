# FinFlow API Reference

All FinFlow API endpoints live under `/api/*`, are wrapped by `withApi()` (`src/lib/with-api.ts`), validate inputs with Zod, enforce sliding-window rate limits via Upstash Redis, and return a uniform JSON envelope (except binary downloads and SSE streams).

---

## Standard Response Envelope

### Success
```json
{
  "success": true,
  "data": { "id": "675c1f..." },
  "error": null,
  "meta": {
    "requestId": "9f3c7d10-4b2a-4c9e-a761-31b5d8f01a22",
    "timestamp": "2026-12-13T10:00:00.000Z"
  }
}
```

### Error
```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Document exceeds the maximum allowed size of 10 MB",
    "details": {}
  },
  "meta": {
    "requestId": "9f3c7d10-4b2a-4c9e-a761-31b5d8f01a22",
    "timestamp": "2026-12-13T10:00:00.000Z"
  }
}
```

### Authentication & CSRF Headers
- Authenticated endpoints read the `httpOnly` `finflow_session` JWT cookie.
- Mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify same-origin `Origin`/`Referer` headers and expect `X-Requested-With: FinFlow` (automatically attached by `src/lib/http.ts`).
- Cron endpoints require `Authorization: Bearer <CRON_SECRET>`.

---

## 1. Health & Auth

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns service liveness and timestamp. |
| `POST` | `/api/auth/signup` | Public | Register with name, email, password; sends verification email. |
| `POST` | `/api/auth/login` | Public | Authenticates user, sets `httpOnly` access + refresh cookies (supports 2FA). |
| `POST` | `/api/auth/logout` | Session | Revokes active refresh token and clears cookies. |
| `POST` | `/api/auth/refresh` | Refresh Cookie | Rotates refresh token and issues a new access JWT. |
| `GET` | `/api/auth/session` | Session | Returns current authenticated user summary. |
| `POST` | `/api/auth/verify-email` | Public | Verifies email address from token. |
| `POST` | `/api/auth/resend-verification` | Public | Re-sends verification email (`AUTH_STRICT`). |
| `POST` | `/api/auth/forgot-password` | Public | Issues 30-minute single-use password reset email (`AUTH_STRICT`). |
| `GET` | `/api/auth/reset-password` | Public | Non-destructively validates reset token presence, usage, and expiry (`AUTH_STRICT`). |
| `POST` | `/api/auth/reset-password` | Public | Resets password with token and invalidates prior sessions. |
| `POST` | `/api/auth/2fa/verify` | Session | Verifies 6-digit TOTP or single-use backup code with optional 30-day trusted-device cookie. |
| `POST` | `/api/auth/change-password` | Session | Changes password after verifying current password. |
| `GET` | `/api/auth/history` | Session | Lists recent login history records. |
| `GET` | `/api/auth/google/url` | Public | Returns Google OAuth sign-in authorization URL. |

---

## 2. Dashboard, Accounts & Categories

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard?range=30d` | Session | Single Redis-cached aggregated command-center payload (`7d`, `30d`, `90d`, `ytd`, `1y`, `custom`). |
| `PATCH` | `/api/dashboard/preferences` | Session | Saves widget order and hidden widget IDs. |
| `POST` | `/api/dashboard/advisor` | Session | Contextual quick AI analysis (`AI_STRICT`). |
| `GET` / `POST` | `/api/accounts` | Session | List accounts with net worth summary / create new account. |
| `GET` / `PATCH` / `DELETE` | `/api/accounts/[id]` | Session | Fetch detail + 6m trend, update, or soft-delete account. |
| `POST` | `/api/accounts/transfer` | Session | Atomic balance transfer between two accounts inside a transaction. |
| `POST` | `/api/accounts/[id]/adjust` | Session | Audited manual balance adjustment. |
| `POST` | `/api/accounts/[id]/reconcile` | Session | Reconciles ledger sum against stored balance with optional auto-fix. |
| `PATCH` | `/api/accounts/reorder` | Session | Persists custom account card display order. |
| `GET` / `POST` | `/api/categories` | Session | List / create categories (2-level hierarchy). |
| `GET` / `PATCH` / `DELETE` | `/api/categories/[id]` | Session | Fetch, update, or soft-delete category. |
| `GET` | `/api/categories/tree` | Session | Hierarchical category tree with monthly spend totals. |
| `POST` | `/api/categories/merge` | Session | Safely reassigns records from source category to target category. |
| `POST` | `/api/categories/seed` | Session | Seeds default India expense & income categories. |
| `GET` / `POST` | `/api/tags` | Session | List / create user tags. |
| `PATCH` / `DELETE` | `/api/tags/[id]` | Session | Rename or soft-delete a tag. |

---

## 3. Income, Expenses & Budgets

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` / `POST` | `/api/income` | Session | Paginated income list with filters / create income + atomic balance credit. |
| `GET` / `PATCH` / `DELETE` | `/api/income/[id]` | Session | Fetch, edit (recomputes balance delta), or soft-delete income. |
| `POST` | `/api/income/bulk` | Session | Bulk delete or bulk category reassignment. |
| `GET` | `/api/income/summary` | Session | Monthly comparison, top source, and 6-month sparkline. |
| `GET` / `POST` | `/api/expenses` | Session | Paginated expense list / create expense + atomic balance debit + budget check. |
| `GET` / `PATCH` / `DELETE` | `/api/expenses/[id]` | Session | Fetch, edit, or soft-delete expense. |
| `POST` | `/api/expenses/bulk` | Session | Bulk delete or category reassignment for expenses. |
| `GET` | `/api/expenses/summary` | Session | Today/week/month totals, daily average, and top categories. |
| `POST` | `/api/expenses/parse` | Session | AI natural-language expense parser (`AI_STRICT`). |
| `GET` | `/api/expenses/subscriptions` | Session | Normalized monthly cost of recurring expense subscriptions. |
| `GET` | `/api/expenses/suggest-category` | Session | Redis-cached merchant-to-category suggestion. |
| `POST` | `/api/expenses/receipts` | Session | Upload JPEG/PNG/WebP/PDF receipt (`<= 10 MB`, magic-byte verified) via Unified `MediaService` (or attach `receiptMediaId` directly via `POST /api/expenses`). |
| `GET` / `POST` | `/api/budgets` | Session | List monthly budgets with utilization / create budget. |
| `PATCH` / `DELETE` | `/api/budgets/[id]` | Session | Update limit/threshold or soft-delete budget. |

---

## 4. Groups, Loans & Investments

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` / `POST` | `/api/groups` | Session | List user groups / create group. |
| `POST` | `/api/groups/accept-invite` | Session | Join a group using a 7-day invitation token. |
| `GET` / `PATCH` / `DELETE` | `/api/groups/[id]` | Session | Group detail, settings update, or soft delete. |
| `POST` / `DELETE` | `/api/groups/[id]/members` | Session | Invite or remove group members. |
| `GET` / `POST` | `/api/groups/[id]/expenses` | Session | List / add split expense (`equal`, `exact`, `percentage`, `shares`). |
| `PATCH` / `DELETE` | `/api/groups/[id]/expenses/[expenseId]` | Session | Edit or soft-delete a group expense with audit diff. |
| `POST` | `/api/groups/[id]/expenses/[expenseId]/mirror` | Session | Mirror user's share into personal expenses. |
| `GET` | `/api/groups/[id]/balances` | Session | Net balances and simplified minimum-transfer settlements. |
| `GET` / `POST` | `/api/groups/[id]/settle` | Session | List / record settlement payment. |
| `POST` | `/api/groups/[id]/remind` | Session | Email settlement reminder (`AUTH_STRICT`). |
| `GET` / `POST` | `/api/loans` | Session | List / create lent or borrowed loan record. |
| `GET` / `PATCH` / `DELETE` | `/api/loans/[id]` | Session | Loan detail with amortization schedule, update, or soft delete. |
| `GET` / `POST` / `DELETE` | `/api/loans/[id]/payments` | Session | Record or revert partial/full repayments (optional account sync). |
| `POST` | `/api/loans/[id]/remind` | Session | Email counterparty payment reminder (`AUTH_STRICT`). |
| `GET` | `/api/loans/summary` | Session | Total lent, borrowed, overdue, and net position. |
| `GET` | `/api/loans/people` | Session | Aggregated per-person receivable/payable ledger. |
| `PATCH` | `/api/loans/notifications` | Session | Mark loan overdue alerts as read. |
| `GET` / `POST` | `/api/investments/holdings` | Session | List / add holdings across stocks, MFs, crypto, metals, FD/RD/PPF. |
| `GET` / `PATCH` / `DELETE` | `/api/investments/holdings/[id]` | Session | Holding detail, price history, transactions, edit, or delete. |
| `GET` / `POST` | `/api/investments/transactions` | Session | Log buy/sell/dividend/SIP trade (updates weighted average cost). |
| `DELETE` | `/api/investments/transactions/[id]` | Session | Soft-delete trade and recompute holding ledger. |
| `GET` | `/api/investments/portfolio` | Session | Live portfolio KPIs, allocations, XIRR, and movers. |
| `GET` / `POST` | `/api/investments/prices` | Session | Fetch cached quote or force refresh for portfolio symbols. |
| `GET` / `POST` / `DELETE` | `/api/investments/watchlist` | Session | Manage watched market symbols. |
| `GET` | `/api/investments/news` | Session | Redis-cached market headlines with sentiment tags. |
| `POST` | `/api/investments/[id]/analyze` | Session | Grounded AI move explanation with educational disclaimer (`AI_STRICT`). |
| `PATCH` | `/api/investments/alerts` | Session | Acknowledge investment loss or SIP alerts. |

---

## 5. AI Advisor, Import/Export & Google Sheets

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/ai/chat` | Session | SSE streaming financial advisor chat (`AI_STRICT`). |
| `GET` | `/api/ai/conversations` | Session | List saved advisor conversations. |
| `GET` / `DELETE` | `/api/ai/conversations/[id]` | Session | Load messages or soft-delete a conversation. |
| `GET` | `/api/ai/insights` | Session | Fetch persisted weekly/on-demand insights. |
| `POST` | `/api/ai/insights/generate` | Session | Generate fresh insights from verified DB totals (`AI_STRICT`). |
| `PATCH` | `/api/ai/insights/[id]` | Session | Mark insight read or dismissed. |
| `GET` / `POST` | `/api/goals` | Session | List / create financial savings goals. |
| `GET` / `PATCH` / `DELETE` | `/api/goals/[id]` | Session | Update progress or delete goal. |
| `POST` | `/api/goals/[id]/plan` | Session | Generate AI + deterministic step-by-step goal plan (`AI_STRICT`). |
| `POST` | `/api/ai/simulate` | Session | Deterministic 5-scenario What-If Simulator + AI commentary. |
| `GET` / `PATCH` | `/api/ai/settings` | Session | Read or toggle AI advisor access & preferred provider. |
| `GET` | `/api/import/template?type=expenses` | Session | Download styled `.xlsx` template with user dropdown validations & `Instructions` sheet. |
| `POST` | `/api/import/parse` | Session | Parse uploaded `.xlsx`/`.csv` (`<= 5 MB` multipart or `{ mediaId, targetType }` temporary `import_file` auto-deleted after parse) and auto-detect column mapping. |
| `POST` | `/api/import/validate` | Session | Row/cell Zod validation + duplicate fingerprinting + unknown category/account detection. |
| `POST` | `/api/import/commit` | Session | Commit validated rows in 100-row transactional batches; records `ImportJob`. |
| `POST` | `/api/import/error-report` | Session | Generate downloadable `.xlsx` report of failed rows. |
| `GET` | `/api/import/jobs` | Session | List past import jobs. |
| `POST` | `/api/import/jobs/[id]/undo` | Session | Atomically soft-delete records from an import job and reverse balance impacts. |
| `POST` | `/api/import/restore` | Session | Restore a FinFlow JSON backup (`merge` or `replace` mode). |
| `GET` | `/api/export?type=all&format=xlsx` | Session | Export filtered `.xlsx` (multi-sheet + Summary), streamed `.csv`, or full `.json` backup. |
| `GET` / `POST` | `/api/google/connect` | Session | Initiate least-privilege Google OAuth 2.0 connection. |
| `GET` | `/api/google/callback` | Session | Verify CSRF state, exchange code, encrypt refresh token (AES-256-GCM). |
| `GET` / `PATCH` | `/api/google/status` | Session | Inspect connection status or update module/auto-sync preferences. |
| `POST` | `/api/google/sync` | Session | Sync selected modules to `'FinFlow Data'` Google Spreadsheet. |
| `POST` | `/api/google/disconnect` | Session | Revoke token and clear stored credentials. |

---

## 6. Document Vault

### `GET /api/documents`
Lists paginated documents scoped to the signed-in user.

Query parameters: `page`, `limit`, `search`, `type`, `tag`, `linkedType`, `linkedId`, `expiryFilter` (`all | expiring_soon | expired | has_expiry`), `sortBy`, `sortOrder`.

### `POST /api/documents`
Multipart form upload (`multipart/form-data`):
- `file` (required): PDF, JPG, PNG, XLSX, or DOCX (`<= 10 MB`, magic-byte verified, virus-scanned).
- `title` (required), `type`, `tags` (JSON array or comma-separated), `expiryDate` (ISO string), `linkedEntity` (`{"type":"account|loan|investment|group","id":"..."}`), `notes`.

Example response (`201 Created`):
```json
{
  "success": true,
  "data": {
    "id": "675c8a91e4b012a4f0001122",
    "title": "HDFC Health Insurance Policy 2026",
    "type": "policy",
    "tags": ["health", "insurance", "fy26"],
    "linkedEntity": null,
    "file": {
      "url": "/api/documents/675c8a91e4b012a4f0001122/download",
      "name": "hdfc-health-2026.pdf",
      "size": 482910,
      "mimeType": "application/pdf",
      "storageProvider": "s3",
      "inlinePreviewable": true
    },
    "expiryDate": "2027-03-31T00:00:00.000Z",
    "expiryStatus": "valid",
    "daysUntilExpiry": 108,
    "notes": "Policy #POL-992817",
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  },
  "error": null,
  "meta": { "requestId": "...", "timestamp": "..." }
}
```

### `GET / PATCH / DELETE /api/documents/[id]`
- `GET`: Fetch document metadata.
- `PATCH`: Update metadata (JSON or `multipart/form-data`), optionally replace the attached file (old file is deleted from storage after DB commit), or pass `{ "restore": true }` to undo soft delete.
- `DELETE`: Soft-deletes the document (`deletedAt = now`).

### `GET /api/documents/[id]/download`
- `?sign=1&disposition=inline|attachment`: Requires authenticated session; returns `{ url, expiresAt, disposition, inlinePreviewable, fileName, mimeType }` (10-minute signed URL).
- Direct stream (no `sign=1`): Authorizes via active session OR verified HMAC query parameters (`exp`, `uid`, `sig`) and streams bytes with `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.

---

## 7. Settings & Cron Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` / `PATCH` | `/api/settings` | Session | Read or update profile, preferences, appearance, notifications, AI, and payment methods. |
| `POST` / `DELETE` | `/api/settings/avatar` | Session | Upload avatar (`multipart/form-data` `<= 5 MB`) or link signed `mediaId` (`{ mediaId }`) via `MediaService`, or clear avatar (deletes prior asset). |
| `POST` | `/api/settings/email-change` | Session | Request re-verified email change. |
| `POST` | `/api/settings/email-change/confirm` | Session | Confirm token and refresh signed session cookie. |
| `GET` / `DELETE` | `/api/settings/sessions` | Session | List active sessions or revoke all other sessions. |
| `DELETE` | `/api/settings/sessions/[id]` | Session | Revoke one specific session. |
| `POST` | `/api/settings/2fa/setup` | Session | Generate encrypted pending TOTP secret + QR data URL. |
| `POST` | `/api/settings/2fa/verify` | Session | Verify 6-digit TOTP code, enable 2FA, return one-time backup codes. |
| `POST` | `/api/settings/2fa/disable` | Session | Disable 2FA after verifying password + TOTP/backup code. |
| `GET` / `POST` / `DELETE` | `/api/settings/push` | Session | Manage VAPID Web Push subscriptions. |
| `POST` | `/api/settings/push/test` | Session | Send test Web Push notification. |
| `POST` | `/api/settings/ai/clear-history` | Session | Soft-delete AI conversations, messages, and insights. |
| `POST` | `/api/settings/data/delete-all` | Session | Wipe workspace financial data while preserving account login. |
| `POST` | `/api/settings/account/delete` | Session | Request password-verified account deletion confirmation email. |
| `POST` | `/api/settings/account/delete/confirm` | Session | Soft-delete account and clear session cookies. |
| `GET` / `POST` | `/api/cron/recurring` | `CRON_SECRET` | Daily recurring income & expense processor. |
| `GET` / `POST` | `/api/cron/google-sheets-sync` | `CRON_SECRET` | Daily automatic Google Sheets sync. |
| `GET` / `POST` | `/api/cron/loans-overdue` | `CRON_SECRET` | Daily overdue loan detection & email alerts. |
| `GET` / `POST` | `/api/cron/documents-expiry` | `CRON_SECRET` | Daily document expiry email reminders. |
| `GET` / `POST` | `/api/cron/investments-refresh` | `CRON_SECRET` | 4-hourly market price refresh, loss alerts & SIP reminders. |
| `GET` / `POST` | `/api/cron/ai-weekly-insights` | `CRON_SECRET` | Weekly AI insights & monthly health report emails. |
| `GET` / `POST` | `/api/cron/digest` | `CRON_SECRET` | Daily batched email digest + weekly notification summary (supports `?mode=daily\|weekly\|auto`). |
| `GET` / `POST` | `/api/cron/bills` | `CRON_SECRET` | Daily bill reminder evaluation, overdue marking, and deduplicated `NotificationService` alerts. |
| `GET` / `POST` | `/api/cron/reports` | `CRON_SECRET` | Daily scheduled report processor emailing weekly/monthly PDF attachments via Nodemailer. |
| `GET` / `POST` | `/api/cron/networth` | `CRON_SECRET` | Daily job capturing/updating monthly `NetWorthSnapshot` records and sending 6-month valuation reminders via `NotificationService`. |

---

## 8. Public Marketing, Newsletter, SEO & Admin Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/contact` | Public (`CONTACT_HOURLY`: 3/hr/IP) | Validates contact inquiry with Zod, filters honeypot bots, persists `ContactMessage`, and sends Nodemailer sender acknowledgement + owner notification. |
| `POST` | `/api/newsletter/subscribe` | Public (`NEWSLETTER_HOURLY`: 5/hr/IP) | Registers or refreshes a `Subscriber` in `pending` state and emails a double opt-in confirmation link + one-click unsubscribe link. |
| `POST` | `/api/newsletter/confirm` | Public | Verifies SHA-256 confirmation token and activates newsletter subscription (`status: 'active'`). |
| `POST` | `/api/newsletter/unsubscribe` | Public | Verifies unsubscribe token and marks subscriber `unsubscribed`. |
| `GET` | `/api/og?title=...&subtitle=...&section=...` | Public | Dynamically generates a `1200×630` PNG OpenGraph social card (`ImageResponse`). |
| `GET` | `/blog/rss.xml` | Public | Standards-compliant RSS 2.0 XML feed for FinFlow blog articles. |
| `GET` | `/api/admin/overview` | Admin Session (`role === 'admin'`) | Returns user counts, active/pending subscriber metrics, and recent contact inquiries for `/admin`. |
| `GET` | `/api/onboarding` | Session | Returns `user.onboarding` progress, existing data summary (for safe re-onboarding), live 6-item Getting-Started checklist, and `isDemo` record counts. |
| `PATCH` | `/api/onboarding` | Session | Persists step progress, skip/resume, tour/checklist state, and non-destructive step payloads (currency/timezone, starter accounts, categories, budget style, first goal, notifications). |
| `POST` | `/api/onboarding/demo` | Session (`AUTH_STRICT`) | Transactionally & idempotently loads clearly labelled `[Demo]` sample data flagged `isDemo: true` without overwriting existing records. |
| `DELETE` | `/api/onboarding/demo` | Session (`AUTH_STRICT`) | Transactionally soft-deletes only `{ userId, isDemo: true }` records across all collections while keeping real user data untouched. |

---

## 9. Unified Notifications & Web Push

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Session | Paginated notification feed (`page`, `limit`, `tab=all\|unread`, `type`, `severity`, `search`) plus `unreadCount` and `hasMore`. |
| `PATCH` | `/api/notifications/[id]` | Session | Marks a notification read (`{ "read": true }`) or unread (`{ "read": false }`) and broadcasts updated unread count. |
| `DELETE` | `/api/notifications/[id]` | Session | Soft-deletes a notification (`deletedAt = now`) and updates unread count cache. |
| `POST` | `/api/notifications/read-all` | Session | Marks all unread notifications read (optionally filtered by `{ "type": "..." }`). |
| `GET` | `/api/notifications/stream` | Session | Server-Sent Events (SSE) stream pushing `connected`, `notification`, `read`, `read_all`, `deleted`, and `heartbeat` events in real time. |
| `GET` / `POST` / `DELETE` | `/api/push/subscribe` | Session | Lists active browser Web Push subscriptions, registers a new VAPID subscription (`endpoint`, `keys.p256dh`, `keys.auth`, `deviceLabel`), or unsubscribes by `endpoint`. |

---

## 10. Bills, Subscriptions & Financial Calendar

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` / `POST` | `/api/bills` | Session | Lists paginated bills with monthly/yearly subscription totals and 30-day due timeline (`type`, `status`, `frequency`, `dueFilter`, `search`, `sortBy`) / creates a new recurring bill or subscription. |
| `GET` / `PATCH` / `DELETE` | `/api/bills/[id]` | Session | Fetch detail with price-change & payment history, update (automatically records `priceHistory` on amount change, or `{ "restore": true }` for Undo), or soft-delete bill. |
| `POST` | `/api/bills/[id]/pay` | Session | Marks a bill cycle as paid inside a MongoDB ACID transaction, creating a linked `Expense` and decrementing `Account.currentBalance`. |
| `POST` | `/api/bills/[id]/skip` | Session | Skips a single cycle (`action: 'skip'`) or snoozes the cycle due date by 1–30 days (`action: 'snooze'`). |
| `GET` | `/api/bills/insights?includeAi=false\|true` | Session (`AI_STRICT`) | Detects untracked recurring subscriptions from repeated merchant expenses and returns unused/price-creeping subscription hints (deterministic + optional PII-stripped AI audit). |
| `GET` | `/api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD&kinds=...` | Session | Returns color-coded unified Financial Calendar events across bills, subscriptions, EMIs, credit-card dues, loan dues, recurring salary days, and active SIPs plus cashflow totals. |
| `PATCH` | `/api/calendar` | Session | Drag-to-reschedule a single bill occurrence (`billId`, `originalDueDate`, `newDueDate`) via one-off `dueDateOverrides` without altering future recurring `dueDay` cycles. |

---

## 11. Reports & Analytics

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/reports/[type]` | Session | Executes any of the 10 prebuilt reports (`monthly_summary`, `annual_summary`, `category`, `cash_flow`, `net_worth`, `account`, `investment_performance`, `loans_lending`, `group_settlement`, `tax_helper`) or `custom` Report Builder query via chunked MongoDB aggregation pipelines with versioned Redis caching, supporting `from`, `to`, `compare=none\|previous_period\|previous_year`, `groupBy`, `metric`, `chartType`, `financialYearStart`, and filters. |
| `GET` / `POST` | `/api/reports/saved` | Session | Lists saved custom/prebuilt report configurations (`page`, `limit`, `search`) or saves a new named `SavedReport` configuration. |
| `PATCH` / `DELETE` | `/api/reports/saved/[id]` | Session | Renames/updates a `SavedReport` (or `{ "restore": true }` for Undo) or soft-deletes it. |
| `POST` | `/api/reports/export` | Session (`AI_STRICT`) | Exports any prebuilt or custom report as a branded PDF (`@react-pdf/renderer` with validated chart PNG image or vector SVG fallback & page numbers), Excel (`.xlsx` via `exceljs`), or formula-safe CSV. |
| `GET` / `POST` | `/api/reports/schedule` | Session | Lists scheduled weekly/monthly PDF report email deliveries or creates a new `ReportSchedule` (delivered via `/api/cron/reports` + Nodemailer PDF attachment). |
| `PATCH` / `DELETE` | `/api/reports/schedule/[id]` | Session | Updates cadence, delivery day, recipient email, or active toggle on a scheduled report, or soft-deletes it. |
| `GET` / `POST` | `/api/reports/share` | Session | Lists active/revoked read-only share links or creates an expiring HS256-signed read-only share URL (`/reports/share/[token]`) with configurable TTL (1–90 days). |
| `GET` / `DELETE` | `/api/reports/share/[token]` | Public (signed token) / Session (`DELETE`) | `GET` verifies the HS256 signature, expiry, and revocation hash to return a read-only report snapshot without login; `DELETE` revokes a share link by owner. |

---

## 12. Net Worth, Non-Market Assets & Liabilities

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/networth` | Session | Computes unified net worth (`accounts + investments + assets − liabilities − borrowed loans`) with Redis versioned caching, MoM delta, debt-to-asset ratio, monthly EMI total, asset allocation slices, and stale-asset valuation alerts (>180 days). |
| `GET` / `POST` | `/api/networth/history?range=6m\|1y\|2y\|all` | Session | `GET` returns monthly `NetWorthSnapshot` series merged with live current-month totals; `POST` records or refreshes the current month's snapshot manually. |
| `GET` / `POST` | `/api/assets` | Session | Paginated non-market asset list (`page`, `limit`, `type`, `search`, `needsRevaluation`, `sortBy`, `sortOrder`) or creates a new physical/private asset with initial valuation history. |
| `GET` / `PATCH` / `DELETE` | `/api/assets/[id]` | Session | Fetch detail with valuation history, update asset fields (auto-logs manual valuation history on `currentValue` change; supports `{ "restore": true }` for Undo), or soft-delete. |
| `POST` | `/api/assets/[id]/valuations` | Session | Appends a manual valuation entry to `valuationHistory[]`, updates `currentValue` and `lastValuedAt`, and invalidates Net Worth & Dashboard caches. |
| `POST` | `/api/assets/[id]/ai-review` | Session (`AI_STRICT`) | Generates a PII-stripped AI valuation review checklist grounded strictly in recorded asset figures (`Educational information, not financial advice.`). |
| `GET` / `POST` | `/api/liabilities` | Session | Paginated liabilities list (`page`, `limit`, `type`, `search`, `sortBy`, `sortOrder`) or creates a new liability (validates optional `linkedLoanId` ownership to prevent double-counting). |
| `GET` / `PATCH` / `DELETE` | `/api/liabilities/[id]` | Session | Fetch detail, update liability fields (supports `{ "restore": true }` for Undo), or soft-delete. |

---

## 13. Cross-Cutting Utilities (Search, Trash & Activity Log)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/search?q=...&limit=5&types=...` | Session | Searches user-scoped records across transactions (expenses, incomes, transfers), accounts, categories/tags, loans, holdings, groups, documents, and workspace pages, returning ranked grouped hits. |
| `GET` | `/api/trash?page=1&limit=25&entity=...&search=...` | Session | Lists soft-deleted records across all 16 soft-deletable modules with 30-day retention countdowns, expiring-soon counts, and per-entity totals. |
| `POST` | `/api/trash/[entity]/[id]/restore` | Session | Restores a soft-deleted record. For balance-impacting entities (`expense`, `income`, `transfer`), verifies active linked accounts and re-applies exact integer balance deltas inside a MongoDB transaction. |
| `DELETE` | `/api/trash/[entity]/[id]` | Session | Permanently deletes a soft-deleted record from Trash (strictly requires `deletedAt !== null`), cleaning up child records and stored document blobs. |
| `GET` / `POST` | `/api/cron/trash-purge` | `CRON_SECRET` | Daily auto-purge cron (`30 2 * * *` UTC) permanently deleting soft-deleted records older than 30 days. |
| `GET` | `/api/activity?page=1&limit=30&entity=...&action=...&from=...&to=...&search=...` | Session | Lists paginated audit log entries (`create`, `update`, `delete`, `restore`, `login`, `export`, `import`) with summary facets, HMAC-hashed IP fingerprints, and field-level diffs. |
| `GET` | `/api/activity/[entity]/[id]` | Session | Returns chronological field-level change history (`before → after`) for a specific record (powers `RecordHistoryDrawer`). |

---

## 14. In-App Support (Help Center, Feedback & What's New)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/help/articles?q=...&category=...&slug=...` | Session | Returns searchable Markdown help articles from `src/content/help/` across 6 categories (`getting-started`, `accounts`, `imports`, `ai`, `investments`, `security`) enriched with per-user vote state, aggregate helpful counts, and related article links. |
| `POST` | `/api/help/vote` | Session | Upserts the authenticated user's `"Was this helpful?"` vote (`{ slug, helpful: boolean }`) against a verified Help Center article slug and returns updated tallies. |
| `POST` | `/api/feedback` | Session (`FEEDBACK_HOURLY`: 10/hr/user) | Accepts JSON or `multipart/form-data` (`type: bug\|idea\|question`, `message`, optional magic-byte-verified screenshot `<= 2 MB`, auto-attached `currentPage` & `appVersion`), saves to `FeedbackModel`, and emails the app owner via Nodemailer. |
| `GET` | `/api/support/releases` | Session | Parses `CHANGELOG.md` and returns the current `APP_CONFIG.VERSION` plus recent release highlights for the one-time-per-version What's New modal. |

---

## 15. Owner-Only Admin Panel & Global Announcements

Every `/api/admin/*` endpoint enforces `withApi({ requireAuth: true, requireRole: 'admin' })`, returns strictly aggregate counts (never raw user financial ledgers unless a user explicitly grants temporary support access), and records all mutations in `AuditLogModel`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/admin/overview` | Admin (`requireRole('admin')`) | Aggregate totals (users, active 7d, new users/day, records per module, vault storage bytes, open inbox count, active feature flags). |
| `GET` | `/api/admin/users` | Admin | Paginated, searchable user list with status/role filters and aggregate summary counts. |
| `GET` / `PATCH` / `DELETE` | `/api/admin/users/[id]` | Admin | `GET` returns privacy-safe per-module record counts & storage bytes; `PATCH` runs `disable`, `enable`, `force_logout`, or `resend_verification`; `DELETE` soft-deletes an account on user request and revokes sessions. |
| `GET` | `/api/admin/ai` | Admin | Monthly AI call totals, provider breakdown (Gemini/Grok/NVIDIA), live 6-key Gemini cooldown TTLs from Upstash Redis, failure rate, estimated USD cost, and per-user monthly usage. |
| `GET` | `/api/admin/jobs` | Admin | Status, last run time, duration, and recent execution logs for all 11 allowlisted Vercel cron jobs. |
| `POST` | `/api/admin/jobs/[jobKey]/trigger` | Admin | Manually executes an allowlisted cron service directly (zero SSRF) and persists a `CronJobRunModel` + `AuditLog` record. |
| `GET` | `/api/admin/emails` | Admin | Lists outbound Nodemailer SMTP delivery logs (`sent`, `failed`, `retrying`) with aggregate tallies. |
| `POST` | `/api/admin/emails/[id]/retry` | Admin | Retries a failed email log entry via Nodemailer and updates retry counters + audit log. |
| `GET` | `/api/admin/inbox` | Admin | Unified inbox combining `ContactMessageModel` and `FeedbackModel` with kind/status/search filters. |
| `PATCH` | `/api/admin/inbox/[kind]/[id]` | Admin | Updates inbox item status (`new`, `reviewed`, `replied`, `resolved`). |
| `POST` | `/api/admin/inbox/[kind]/[id]/reply` | Admin | Sends an HTML-escaped email reply via Nodemailer and optionally marks the thread resolved. |
| `GET` / `PATCH` | `/api/admin/flags` | Admin | Reads or updates Redis-cached global feature flags (`showPricingPage`, `signupsOpen`, `aiEnabled`, `maintenanceMode`, `maintenanceMessage`). |
| `GET` | `/api/admin/health` | Admin | Executes live timed connectivity pings against MongoDB, Upstash Redis, SMTP, Google Gemini, xAI Grok, and NVIDIA NIM. |
| `GET` / `POST` | `/api/admin/announcements` | Admin | Lists or creates global announcement banners (`info`, `warning`, `critical`, `success`). |
| `PATCH` / `DELETE` | `/api/admin/announcements/[id]` | Admin | Updates, publishes/pauses, or soft-deletes a global announcement banner. |
| `GET` | `/api/announcements/active` | Session | Returns currently live announcements plus active maintenance mode banner for authenticated users (`AnnouncementBanner` in `AppShell`). |




---

## Privacy, Data Rights & Health Probes (v1.9.0+)

| Method | Endpoint | Auth / Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Liveness probe returning app version, uptime, and DB/Redis latency. |
| `GET` | `/api/ready` | Public | Readiness probe returning `200` when MongoDB is ready or `503` when degraded. |
| `GET` | `/api/privacy/export` | Session | Downloads ZIP archive (`personal-data.json` + formula-safe `finflow-data.xlsx`). |
| `GET` | `/api/privacy/backup` | Session | Downloads portable JSON workspace backup snapshot. |
| `POST` | `/api/privacy/backup/restore` | Session + Origin | Validates & restores JSON backup snapshot transactionally. |
| `GET` | `/api/privacy/consents` | Session | Lists user's versioned Terms, Privacy, and Cookie consent records. |
| `POST` | `/api/privacy/consents` | Session + Origin | Persists a versioned consent record (`terms`, `privacy`, `cookies_analytics`). |
| `GET` | `/api/privacy/account-deletion` | Session | Returns active 7-day grace-period account deletion request status. |
| `POST` | `/api/privacy/account-deletion` | Session + Origin | Schedules account deletion (7-day grace period) and sends cancellation email. |
| `DELETE` | `/api/privacy/account-deletion` | Session + Origin | Cancels active scheduled account deletion while authenticated. |
| `POST` | `/api/privacy/account-deletion/cancel` | Public Token | Cancels scheduled account deletion via emailed single-use token. |
| `GET`/`POST` | `/api/cron/data-retention` | `CRON_SECRET` | Daily retention purge (expired tokens, old audit logs, read notifications, expired deletions). |

---

## 16. Insights Studio & Custom Dashboards (v1.10.0+)

All Insights Studio routes are wrapped in `withApi()`, enforce strict `userId` session scoping, and execute only whitelisted registry keys through `QueryCompiler` (zero raw Mongo operators, max 5,000 groups, 8s `maxTimeMS`).

| Method | Endpoint | Auth / Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/insights/metadata` | Session | Returns the whitelisted `DATA_SOURCE_REGISTRY` (11 sources), `CHART_TYPE_REGISTRY` (26 chart types), 12 starter templates, and limits. |
| `POST` | `/api/insights/query` | Session (`INSIGHTS_QUERY`: 45/min) | Compiles and executes a saved `chartId` or ad-hoc `definition` (with optional `dateRangeOverride` or `drillDown`) using Redis source-version caching. |
| `GET` / `POST` | `/api/insights/charts` | Session | Lists user charts (search, source, chartType, tag, favoritesOnly, pinnedOnly, sort) or creates a new `ChartDefinition` (max 100/user) + v1 snapshot. |
| `GET` / `PATCH` / `DELETE` | `/api/insights/charts/[id]` | Session | Reads, updates (auto-incrementing version & saving a `ChartVersion` snapshot), or soft-deletes a chart (unpinning it from dashboards). |
| `POST` | `/api/insights/charts/[id]/duplicate` | Session | Duplicates an existing saved chart with an initial v1 snapshot. |
| `GET` | `/api/insights/charts/[id]/versions` | Session | Lists chronological `ChartVersion` snapshots for a saved chart. |
| `POST` | `/api/insights/charts/[id]/restore` | Session | Restores a soft-deleted chart (empty body) or rolls back to a prior `{ version }` snapshot. |
| `GET` | `/api/insights/charts/[id]/export` | Session | Streams `svg`, `pdf` (`@react-pdf/renderer`), `xlsx` (ExcelJS), or formula-safe `csv` export (`?format=pdf\|xlsx\|csv\|svg`). |
| `POST` | `/api/insights/charts/[id]/share` | Session | Creates an expiring signed read-only share link (`ChartShareLinkModel`) returning `/insights/share/[token]`. |
| `GET` | `/api/insights/share/[token]` | Public Token | Verifies HMAC-signed expiring token and returns read-only chart metadata + live query result. |
| `POST` | `/api/insights/ai/generate` | Session (`AI_STRICT`) | Converts a natural-language prompt into a validated, registry-checked `ChartDefinition` draft via `aiService.generateJSON`. |
| `POST` | `/api/insights/ai/explain` | Session (`AI_STRICT`) | Generates a concise narrative explanation of aggregated chart metrics (PII-stripped; adds educational disclaimer on investment/net-worth charts). |
| `GET` / `POST` | `/api/insights/reports` | Session | Lists or saves composed multi-chart reports (`InsightReportModel`). |
| `DELETE` | `/api/insights/reports/[id]` | Session | Soft-deletes a composed multi-chart report. |
| `GET` / `POST` | `/api/dashboards` | Session | Lists user dashboards (auto-seeding `Overview` on first visit) or creates/duplicates a custom dashboard tab. |
| `GET` / `PATCH` / `DELETE` | `/api/dashboards/[id]` | Session | Reads, renames / sets default, or soft-deletes a non-final dashboard tab. |
| `PATCH` | `/api/dashboards/[id]/layout` | Session | Persists reordered, resized, or edited widget grids (`widgets[]` + responsive breakpoints). |
| `POST` | `/api/dashboards/[id]/widgets` | Session | Pins a built-in widget or saved custom chart to a dashboard layout. |
| `DELETE` | `/api/dashboards/[id]/widgets/[widgetId]` | Session | Unpins/removes a widget from a dashboard layout. |

---

## 17. Unified Media Service (`Cloudinary` Signed Uploads & Delivery)

All uploads share one centralized pipeline in `src/modules/media/` with workspace-scoped folders (`finflow/<env>/<workspaceId>/<kind>`). See [`docs/MEDIA.md`](MEDIA.md) for upload kind limits and transformations.

| Method | Endpoint | Auth / Guard | Description |
| --- | --- | --- | --- |
| `POST` | `/api/media/sign` | Session (`admin` for `blog_cover`/`og_image`) | Validates file policy (`kind`, format, MIME, max bytes) and issues a server-signed Cloudinary upload payload (`api_secret` stays server-side) or local fallback intent. |
| `POST` | `/api/media/register` | Session | Verifies folder ownership (`finflow/<env>/<workspaceId>/<kind>/*`) and Cloudinary metadata, creates `MediaModel`, invalidates usage cache, and emits `media.uploaded`. |
| `GET` | `/api/media/usage` | Session | Returns workspace storage byte breakdown by `kind`, Cloudinary plan quota metrics, and `isNearLimit` (`>= 80%`) alert flag. |
| `GET` | `/api/media/[id]` | Session | Fetches a registered workspace asset DTO with fresh `deliveryUrl` and `thumbnailUrl`. |
| `DELETE` | `/api/media/[id]` | Session | Soft-deletes the `Media` record and removes the Cloudinary asset (queuing `BackgroundJobModel` `media_delete` retries if Cloudinary fails transiently). |
| `GET` | `/api/media/[id]/url` | Session | Generates an on-demand delivery URL (short-lived signed URL for private `authenticated` assets, or optimized `f_auto,q_auto` / `pg_1,f_jpg` PDF thumbnail URL). |



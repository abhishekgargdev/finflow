# Expenses, Budgets & Smart Add Module

## Data Models

### `Expense` (`src/modules/expenses/model.ts`)
- **Fields**: `userId`, `accountId`, `categoryId`, `subCategoryId` (nullable), `amount` (positive integer minor units), `currency`, `date` (UTC), `merchant`, `normalizedMerchant`, `notes`, `tags[]`, `paymentMethod` (`cash | upi | card | netbanking | other`), `attachments[]` (receipt image metadata & URL/data-URI), `isRecurring`, `recurrenceRule` (`frequency`, `interval`, `startDate`, `endDate`, `nextRunAt`), `recurrenceParentId`, `recurrenceOccurrenceKey`, `isSplit`, `groupExpenseId` (nullable), `deletedAt`.
- **Indexes**:
  - `{ userId: 1, deletedAt: 1, date: -1 }`
  - `{ userId: 1, deletedAt: 1, accountId: 1, date: -1 }`
  - `{ userId: 1, deletedAt: 1, categoryId: 1, date: -1 }`
  - `{ userId: 1, deletedAt: 1, normalizedMerchant: 1, date: -1 }`
  - `{ userId: 1, deletedAt: 1, isRecurring: 1, 'recurrenceRule.nextRunAt': 1 }`
  - Unique partial index `{ userId: 1, recurrenceOccurrenceKey: 1 }` where `recurrenceOccurrenceKey` exists (guarantees idempotent recurring cron execution).

### `Budget` (`src/modules/expenses/model.ts`)
- **Fields**: `userId`, `categoryId` (`null` for overall monthly budget), `period` (`monthly`), `amount` (integer minor units), `alertThreshold` (50–100, default `80`), `thresholdAlertSentMonth`, `exceededAlertSentMonth`, `deletedAt`.
- **Indexes**: Unique partial index `{ userId: 1, categoryId: 1, period: 1 }` where `deletedAt: null`.

## API Endpoints

All endpoints are wrapped with `withApi()` (JWT auth, CSRF origin check, Upstash rate limiting, Zod validation, standardized `{ success, data, error, meta }` envelope):

| Method & Path | Purpose |
| --- | --- |
| `GET /api/expenses` | Paginated, sorted, filtered expense list (date range, account, category, subcategory, payment method, tag, recurring/split flags, min/max amount, search). |
| `POST /api/expenses` | Create expense inside a MongoDB transaction (updates account balance / credit-card used limit, caches merchant category in Redis, evaluates budget alerts). |
| `GET /api/expenses/[id]` | Fetch a single user-scoped expense. |
| `PATCH /api/expenses/[id]` | Edit or restore a soft-deleted expense with atomic balance reconciliation and budget re-evaluation. |
| `DELETE /api/expenses/[id]` | Soft-delete expense and atomically restore the linked account balance (supports Undo toast). |
| `POST /api/expenses/bulk` | Bulk soft-delete or bulk category reassignment inside a transaction. |
| `GET /api/expenses/summary` | Cached summary: Today, This Week, This Month, Top 5 Categories, Daily Average, and Biggest Expense. |
| `POST /api/expenses/parse` | AI Smart Add (`AI_STRICT` rate limit): strips PII, calls provider-agnostic AI chain (`Gemini 6-key rotation -> Grok -> NVIDIA NIM`) to parse natural-language expenses like `"Swiggy 450 yesterday"`. |
| `GET /api/expenses/subscriptions` | Lists active recurring expenses/subscriptions with next due dates and normalized monthly total. |
| `GET /api/expenses/suggest-category` | Returns cached/historical category suggestion for a merchant (`Upstash Redis` + MongoDB fallback). |
| `POST /api/expenses/receipts` | Validates MIME type, size (`<= 500 KB`), and file header magic bytes (JPEG/PNG/WebP), storing via Vercel Blob (`BLOB_READ_WRITE_TOKEN`) or inline Base64 data URI. |
| `GET /api/budgets` | Returns all active monthly budgets with spent, remaining, percent used, and alert status. |
| `POST /api/budgets` | Create an overall or category monthly budget. |
| `PATCH /api/budgets/[id]` | Update budget limit or alert threshold. |
| `DELETE /api/budgets/[id]` | Soft-delete a monthly budget. |
| `GET/POST /api/cron/recurring` | Idempotent `CRON_SECRET`-authenticated cron generating due recurring income and expense entries. |

## Atomic Credit-Card & Balance Rules

- Every expense subtracts its positive integer minor-unit `amount` from `Account.currentBalance` inside `withTransaction()`.
- Because FinFlow stores credit-card debt as negative `currentBalance`, logging a credit-card expense makes `currentBalance` more negative, automatically increasing `usedMinor` and utilization percentage.
- Editing, soft-deleting, or restoring an expense computes exact net deltas per account (`computeExpenseBalanceDeltas`).

## Budget Alerts & Deduplication

- After creating, editing, or restoring an expense in the current month, `budgetService.evaluateAndAlertForMonth()` evaluates both the matching category budget (if any) and the overall monthly budget (if set).
- When spending crosses `alertThreshold` (default `80%`) or reaches `100%`, FinFlow dispatches a Nodemailer HTML alert (`budgetAlertTemplate`) and returns `budgetAlerts[]` in the API response so the UI immediately displays an in-app alert toast.
- `thresholdAlertSentMonth` and `exceededAlertSentMonth` ensure each alert level fires at most once per calendar month.

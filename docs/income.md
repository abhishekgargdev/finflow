# Income Module

The Income module manages one-off and recurring inflows (salary, business, freelance, dividends, rental, interest, etc.) with atomic account balance synchronization, idempotent Vercel Cron recurrence generation, bulk actions, and mobile-first quick entry.

## Data Model (`incomes` collection)
- `userId` (scoped strictly from session), `accountId`, `categoryId`
- `amount` (positive integer minor units), `currency`
- `date` (UTC, validated not > 1 year ahead), `title` (source/title), `notes`
- `tags[]` (deduplicated string list), `attachments[]` (`{ name, url, mimeType, sizeBytes }`, `http:`/`https:` URLs only)
- `isRecurring`, `recurrenceRule` (`frequency: daily | weekly | monthly | yearly`, `interval`, `startDate`, `endDate`, `nextRunAt`)
- `recurrenceParentId`, `recurrenceOccurrenceKey` (unique partial index `{ userId, recurrenceOccurrenceKey }` for strict cron idempotency)
- `status` (`received | scheduled | cancelled`), `deletedAt`

## Atomic Balance Integrity
- Creating a `received` income credits `account.currentBalance` by `+amount` inside a MongoDB transaction (`withTransaction`).
- Updating an income calculates exact signed deltas across old/new `accountId`, `amount`, and `status` so switching accounts or toggling `scheduled` ↔ `received` never drifts balances.
- Deleting (`DELETE /api/income/[id]`) or bulk-deleting reverses received credits atomically; restoring via the Undo toast (`PATCH /api/income/[id]` with `{ restore: true }`) re-applies the credit atomically.
- Accounts reconciliation (`AccountRepository.aggregateTransactionDelta`) includes `incomes` alongside `transactions`.

## Idempotent Vercel Cron (`/api/cron/recurring`)
- Scheduled daily via `vercel.json` (`0 0 * * *`).
- Protected by constant-time verification of `Authorization: Bearer <CRON_SECRET>` against `process.env.CRON_SECRET`.
- Materializes due occurrences up to `now` using deterministic keys (`${templateId}:${YYYY-MM-DD}`) backed by a unique partial index, crediting destination accounts and advancing `recurrenceRule.nextRunAt` atomically per template.

## API Endpoints
All user endpoints are wrapped in `withApi({ requireAuth: true, rateLimit: 'API_NORMAL' })`.

| Method | Route | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/income` | Paginated, sorted, filtered list (`from`, `to`, `accountId`, `categoryId`, `tag`, `status`, `minAmount`, `maxAmount`, `search`) |
| `POST` | `/api/income` | Create income (verifies account & income category ownership, updates account balance atomically) |
| `GET` | `/api/income/[id]` | Fetch single user-scoped income record |
| `PATCH` | `/api/income/[id]` | Update fields or restore soft-deleted entry (`{ restore: true }`) with atomic balance diff |
| `DELETE` | `/api/income/[id]` | Soft-delete entry and reverse account balance credit atomically |
| `POST` | `/api/income/bulk` | Bulk delete (atomic per-account balance reversal) or bulk category reassignment |
| `GET` | `/api/income/summary` | Redis-cached monthly summary (this month, last month, change %, top source, 6-month sparkline) |
| `GET`/`POST` | `/api/cron/recurring` | `CRON_SECRET`-protected idempotent generator for due recurring income rules |

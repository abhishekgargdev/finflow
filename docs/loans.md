# Lending & Borrowing Module (`src/modules/loans`)

## Overview

The FinFlow Lending & Borrowing module tracks personal money lent (`I lent`), personal/bank loans & EMIs (`I borrowed`), automatic simple/compound interest accrual, EMI amortization schedules, part/full repayments with optional atomic Income/Expense syncing, per-person ledgers, a reusable EMI Calculator, WhatsApp/Email reminders, and daily overdue detection via Vercel Cron.

## Models (`src/modules/loans/model.ts`)

- **Loan (`loans`)**: `userId`, `direction` (`lent | borrowed`), `counterparty { name, normalizedName, phone, email }`, `principal` (integer minor units), `currency`, `interestType` (`none | simple | compound`), `interestRate`, `startDate`, `dueDate`, `status` (`active | partial | closed | overdue`), `emi { amount, frequency, totalInstallments } | null`, `notes`, `attachments[]`, `notifyCounterpartyOnOverdue`, `lastOverdueNotifiedAt`, `deletedAt`, timestamps.
- **LoanPayment (`loan_payments`)**: `userId`, `loanId`, `amount` (integer minor units), `date`, `accountId`, `type` (`principal | interest | full`), `notes`, `linkedTransactionKind` (`income | expense | null`), `linkedTransactionId`, `deletedAt`.
- **LoanNotification (`loan_notifications`)**: `userId`, `loanId`, `idempotencyKey` (unique per loan + UTC day), `counterpartyName`, `direction`, `title`, `message`, `outstandingMinor`, `currency`, `isRead`.

## API Endpoints (`/api/loans` & `/api/cron/loans-overdue`)

All `/api/loans/*` routes are wrapped in `withApi()` for JWT authentication, CSRF origin verification, sliding-window rate limiting, and Zod validation, with strict `userId` scoping from the session.

| Method | Path | Description |
| --- | --- | --- |
| `GET / POST` | `/api/loans` | Paginated/filtered list of loans (`direction`, `status`, `person`, `search`, `sortBy`); create a new loan or EMI plan. |
| `GET / PATCH / DELETE` | `/api/loans/[id]` | Load full loan detail (metrics, payment timeline, amortization schedule, WhatsApp link); update loan; soft delete. |
| `GET / POST / DELETE` | `/api/loans/[id]/payments` | List repayments; record part/interest/full payment (optionally creating a linked Income/Expense and updating account balance atomically); remove payment (`?paymentId=...`). |
| `POST` | `/api/loans/[id]/remind` | Rate-limited (`AUTH_STRICT`) Nodemailer reminder to the counterparty and/or loan owner + WhatsApp share URL. |
| `GET` | `/api/loans/summary` | Aggregated You Will Receive, You Owe, Net Position, Monthly EMI Outflow, Overdue count, and unread in-app notifications (cached 60s in Redis). |
| `GET` | `/api/loans/people` | Per-person ledger aggregating Total Lent, Total Borrowed, Open Outstanding, Net Balance, and Overdue counts per counterparty. |
| `PATCH` | `/api/loans/notifications` | Mark one or all in-app overdue loan notifications as read. |
| `GET / POST` | `/api/cron/loans-overdue` | Daily Vercel Cron (`CRON_SECRET` verified with `crypto.timingSafeEqual`) that marks past-due open loans `overdue`, creates deduplicated in-app notifications, and sends Nodemailer alerts. |

## Calculations (`src/modules/loans/calculations.ts`)

- **Interest**: `none` (0), `simple` (`round(P * r * days/365)`), `compound` (monthly compounding `round(P * ((1 + r/12)^months - 1))`).
- **EMI & Amortization**: `calculateEmiMinor()` supports `weekly`, `biweekly`, `monthly`, and `quarterly` plans. `generateAmortizationSchedule()` clamps the final installment so `closingBalanceMinor === 0` with zero principal rounding drift.
- **Dashboard Sync**: `DashboardRepository.findUserLendingRecords()` reads `loans` + `loan_payments` directly to populate the Dashboard Lending snapshot and Upcoming EMIs widget, and every loan/payment write invalidates the Dashboard Redis cache.

# Group Expenses Module (`src/modules/groups`)

## Overview

The FinFlow Group Expenses module provides Splitwise-style shared expense tracking with 4 split types, integer minor-unit precision, a debt simplification engine, full/partial settlements, Nodemailer email invites & payment reminders, field-level edit/delete audit trails, and one-click mirroring into personal Expenses (`groupExpenseId`).

## Models (`src/modules/groups/model.ts`)

- **Group (`groups`)**: `name`, `icon`, `color`, `members[{ memberId, userId, email, name, status, inviteTokenHash, inviteExpiresAt, joinedAt }]`, `createdBy`, `currency`, `deletedAt`, timestamps.
- **GroupExpense (`group_expenses`)**: `groupId`, `title`, `amount` (integer minor units), `currency`, `paidBy[{ memberId, amount }]`, `splitType` (`equal | exact | percentage | shares`), `splits[{ memberId, amount, percentage?, shares? }]`, `category`, `date`, `notes`, `receipt`, `mirroredBy[{ userId, personalExpenseId, mirroredAt }]`, `createdBy`, `updatedBy`, `deletedAt`.
- **GroupSettlement (`group_settlements`)**: `groupId`, `from`, `to`, `amount` (integer minor units), `currency`, `date`, `method` (`upi | cash | bank_transfer | card | other`), `notes`, `isPartial`, `recordedBy`, `deletedAt`.
- **GroupActivity (`group_activities`)**: `groupId`, `action`, `actorUserId`, `actorName`, `summary`, `entityId`, `changes[{ field, before, after }]`, timestamps.

## API Endpoints (`/api/groups`)

All endpoints are wrapped in `withApi()` for JWT authentication, CSRF origin verification, sliding-window rate limiting, and Zod validation. Group membership is enforced on every group-scoped route.

| Method | Path | Description |
| --- | --- | --- |
| `GET / POST` | `/api/groups` | List accessible groups with overall You Owe / Owed to You / Net summary; create a group (inviting email members or adding guests). |
| `POST` | `/api/groups/accept-invite` | Redeem a 7-day email invitation token (SHA-256 hashed in DB) and link the signed-in user to the group. |
| `GET / PATCH / DELETE` | `/api/groups/[id]` | Load full group detail (balances, simplified debts, expenses, settlements, activity); update settings; soft delete (creator only). |
| `POST / DELETE` | `/api/groups/[id]/members` | Invite member via Nodemailer link or add guest by name; remove settled members (blocks removal if balance ≠ 0). |
| `GET / POST` | `/api/groups/[id]/expenses` | Paginated group expenses list; create expense with Zod exact-sum validation for `paidBy` and `splits`. |
| `PATCH / DELETE` | `/api/groups/[id]/expenses/[expenseId]` | Edit or soft-delete expense inside a MongoDB transaction with structured diff audit logging. |
| `POST` | `/api/groups/[id]/expenses/[expenseId]/mirror` | One-click mirror the signed-in user's share into personal `Expense` (`isSplit: true, groupExpenseId`), updating personal account balance atomically. |
| `GET` | `/api/groups/[id]/balances` | Compute per-member net balances and minimal simplified debt transfers. |
| `GET / POST` | `/api/groups/[id]/settle` | List settlements; record full or partial settlement inside a MongoDB transaction. |
| `POST` | `/api/groups/[id]/remind` | Send rate-limited (`AUTH_STRICT`) HTML-escaped Nodemailer payment reminder to a debtor with an email. |

## Split & Simplify-Debts Algorithms (`src/modules/groups/calculations.ts`)

- **Rounding Remainder Handling**: For `equal`, `percentage`, and `shares` splits, each participant receives `Math.floor(...)` integer paise/cents and any rounding remainder paise are deterministically assigned to the **primary payer** (falling back to the first participant if the payer is not in the split), guaranteeing `sum(splits) === totalMinor`.
- **Balance Engine**: `computeMemberBalances()` calculates `netBalanceMinor = paidMinor - owedMinor + settledOutMinor - settledInMinor` with zero-sum conservation (`sum(netBalanceMinor) === 0`).
- **Simplify Debts**: `simplifyDebts()` runs an exact-match pairing pass first (clearing equal-magnitude creditor/debtor pairs in 1 transfer) followed by greedy largest-debtor to largest-creditor matching, minimizing total transfers to at most `N - 1`.

## Dashboard Sync

`DashboardRepository.findUserGroupExpenseSummaries()` aggregates live balances directly from `groups`, `group_expenses`, and `group_settlements`, and every group write invalidates all member dashboard Redis caches (`CACHE_KEYS.DASHBOARD_SUMMARY(userId)`).

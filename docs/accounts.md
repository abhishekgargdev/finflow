# Accounts Module

The Accounts module tracks all user financial accounts—bank accounts, savings accounts, cash wallets, digital wallets, credit cards, and custom accounts—using integer minor units (e.g., paise for INR, cents for USD).

## Data Models

### `Account` (`accounts` collection)
- `userId` (ObjectId, indexed, scoped from session)
- `name`, `type` (`bank | cash | wallet | credit_card | savings | other`)
- `bankName`, `last4` (4 digits, masked as `•••• 1234` in UI)
- `currency`, `openingBalance` (int minor units), `currentBalance` (int minor units)
- `color`, `icon`, `isDefault`, `isArchived`, `sortOrder`
- Credit card fields: `creditLimit` (int minor units), `billingDay` (1–31), `dueDay` (1–31)
- `deletedAt` (soft delete timestamp)

### `Transfer` (`transfers` collection)
- `userId`, `fromAccountId`, `toAccountId`, `amountMinor`, `feeMinor` (optional, deducted from source), `currency`, `date`, `note`, `deletedAt`

### `BalanceAdjustment` (`balance_adjustments` collection)
- Immutable audit entries recording `previousBalanceMinor`, `newBalanceMinor`, `deltaMinor`, `reason`, `date`

## Balance Integrity & Credit Card Convention
- **Credit cards**: Amount owed is stored as a negative `currentBalance` (e.g., `-4500000` for ₹45,000 owed), so `Net Worth = Total Assets - Total Liabilities` equals the sum of active balances.
- **Transactions**: Transfers and balance adjustments run inside MongoDB multi-document sessions (`mongoose.startSession()`) to guarantee atomic balance updates and audit records.
- **Safe Deletion**: `DELETE /api/accounts/[id]` archives the account (`isArchived: true`) automatically whenever linked transactions or transfers exist, preserving historical integrity.
- **Reconciliation**: `POST /api/accounts/[id]/reconcile` computes `openingBalance + transactionsNet + transfersNet + adjustmentsNet` and reports any discrepancy, optionally updating `currentBalance` when `applyFix: true`.

## API Endpoints

All endpoints are wrapped with `withApi({ auth: true, rateLimit: 'api' })` and return `{ success, data, error, meta }`.

| Method | Route | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/accounts` | List user accounts with pagination, filters (`type`, `includeArchived`, `search`), and `NetWorthSummary` |
| `POST` | `/api/accounts` | Create an account (validates `creditLimit` for credit cards) |
| `GET` | `/api/accounts/[id]` | Account detail with monthly in/out, 6-month balance trend, recent activity, and reconciliation breakdown |
| `PATCH` | `/api/accounts/[id]` | Update metadata, default flag, archive status, or credit card terms |
| `DELETE` | `/api/accounts/[id]` | Soft-delete when unused, or archive automatically when linked transactions/transfers exist |
| `POST` | `/api/accounts/transfer` | Atomic transfer between two same-currency user accounts with optional `feeMinor` |
| `POST` | `/api/accounts/[id]/adjust` | Atomic balance adjustment creating a `BalanceAdjustment` audit entry with required `reason` |
| `POST` | `/api/accounts/[id]/reconcile` | Derive balance from ledger entries and optionally apply fix |
| `PATCH` | `/api/accounts/reorder` | Persist drag-to-reorder `sortOrder` via bulkWrite |

## UI Routes
- `/accounts`: Net worth summary header, type filter tabs, search, show archived toggle, animated glassmorphic account cards with drag-to-reorder, quick transfer modal, add/edit modal, balance adjustment modal.
- `/accounts/[id]`: Identity & balance card, monthly inflow/outflow/net flow KPIs, credit card utilization bar & due date reminder, 6-month balance trend / flow chart (`ChartCard`), reconciliation breakdown with one-click fix, and `DataTable` for recent transactions, transfers, and adjustments.

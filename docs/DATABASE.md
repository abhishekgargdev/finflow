# FinFlow Database Schema & Indexing Guide

FinFlow persists all records in **MongoDB** via Mongoose (`src/lib/mongoose.ts`). Every tenant-owned collection follows four strict conventions:

1. **Tenant Isolation**: Every document carries `userId: string` sourced strictly from the authenticated JWT session.
2. **Soft Deletes**: Every financial and user-content collection uses `deletedAt: Date | null` (default `null`). Queries always filter `{ deletedAt: null }` unless explicitly restoring.
3. **Integer Minor Units**: Monetary values are stored as integers (`amountMinor`, `balanceMinor`, `limitMinor`, `principalMinor`, `avgBuyPriceMinor`) alongside an ISO 4217 `currency` string (default `'INR'`).
4. **UTC Timestamps**: All dates (`date`, `dueDate`, `expiryDate`, `createdAt`, `updatedAt`) are stored in UTC and formatted in the user's configured timezone in the UI.

---

## Collections Overview

| Collection | Model | Module | Key Fields | Primary Indexes |
| --- | --- | --- | --- | --- |
| `users` | `UserModel` | `auth` | `name`, `email`, `passwordHash` (`select: false`), `emailVerified`, `avatar`, `googleId`, `role` (`user \| admin`), `currency`, `timezone`, `theme`, `preferences`, `onboarding { ... }`, `failedLoginAttempts`, `lockoutUntil`, `tokenVersion`, `disabledAt`, `disabledReason`, `supportAccessExpiresAt`, `deletedAt` | `{ email: 1 }` (unique), `{ googleId: 1 }` (sparse unique), `{ email: 1, deletedAt: 1 }`, `{ deletedAt: 1, createdAt: -1 }` |
| `auth_tokens` | `AuthTokenModel` | `auth` | `userId`, `type` (`email_verify \| password_reset \| refresh_session`), `tokenHash`, `expiresAt`, `usedAt`, `rememberMe`, `tokenVersion`, `ipAddress`, `userAgent` | `{ tokenHash: 1 }` (unique), `{ expiresAt: 1 }` (TTL `0`), `{ userId: 1, type: 1, usedAt: 1 }` |
| `login_history` | `LoginHistoryModel` | `auth` | `userId`, `provider`, `status`, `ipAddress`, `userAgent`, `deviceLabel`, `createdAt` | `{ userId: 1, createdAt: -1 }` |
| `user_settings` | `UserSettingsModel` | `settings` | `userId`, `phone`, `pendingEmail*`, `preferences`, `appearance`, `notifications` (channels, `emailDigestMode`, quietHours), `ai`, `security`, `lists.paymentMethods`, `deletedAt` | `{ userId: 1 }` (unique partial `{ deletedAt: null }`) |
| `push_subscriptions` | `PushSubscriptionModel` | `notifications` / `settings` | `userId`, `endpoint`, `keys { p256dh, auth }`, `userAgent`, `deviceLabel`, `lastNotifiedAt`, `deletedAt` | `{ userId: 1, endpoint: 1 }` (unique partial `{ deletedAt: null }`) |
| `notifications` | `NotificationModel` | `notifications` | `userId`, `type`, `title`, `body`, `link`, `severity`, `readAt`, `dedupeKey`, `channels { inApp, email, push }`, `emailDigestedAt`, `createdAt`, `deletedAt` | `{ userId: 1, deletedAt: 1, createdAt: -1 }`, `{ userId: 1, readAt: 1, deletedAt: 1, createdAt: -1 }`, `{ userId: 1, type: 1, deletedAt: 1, createdAt: -1 }`, `{ userId: 1, dedupeKey: 1 }` (unique partial `{ deletedAt: null, dedupeKey: { $type: 'string' } }`), `{ 'channels.email': 1, emailDigestedAt: 1, deletedAt: 1, createdAt: -1 }` |
| `accounts` | `AccountModel` | `accounts` | `userId`, `name`, `type`, `institution`, `last4`, `balanceMinor`, `openingBalanceMinor`, `creditLimitMinor`, `billingDay`, `dueDay`, `currency`, `sortOrder`, `isArchived`, `deletedAt` | `{ userId: 1, deletedAt: 1, sortOrder: 1 }`, `{ userId: 1, type: 1, deletedAt: 1 }` |
| `transfers` | `TransferModel` | `accounts` | `userId`, `fromAccountId`, `toAccountId`, `amountMinor`, `currency`, `date`, `note`, `deletedAt` | `{ userId: 1, date: -1, deletedAt: 1 }`, `{ userId: 1, fromAccountId: 1, deletedAt: 1 }`, `{ userId: 1, toAccountId: 1, deletedAt: 1 }` |
| `balance_adjustments` | `BalanceAdjustmentModel` | `accounts` | `userId`, `accountId`, `previousBalanceMinor`, `newBalanceMinor`, `deltaMinor`, `reason`, `date`, `deletedAt` | `{ userId: 1, accountId: 1, date: -1 }` |
| `categories` | `CategoryModel` | `categories` | `userId`, `name`, `type`, `parentId`, `icon`, `color`, `monthlyBudgetMinor`, `isDefault`, `isArchived`, `deletedAt` | `{ userId: 1, type: 1, deletedAt: 1 }`, `{ userId: 1, parentId: 1, deletedAt: 1 }` |
| `tags` | `TagModel` | `categories` | `userId`, `name`, `slug`, `color`, `deletedAt` | `{ userId: 1, slug: 1 }` (unique partial `{ deletedAt: null }`) |
| `incomes` | `IncomeModel` | `income` | `userId`, `amountMinor`, `currency`, `date`, `source`, `accountId`, `categoryId`, `tags[]`, `status`, `isRecurring`, `recurrence`, `idempotencyKey`, `importJobId`, `notes`, `deletedAt` | `{ userId: 1, date: -1, deletedAt: 1 }`, `{ userId: 1, accountId: 1, deletedAt: 1 }`, `{ userId: 1, idempotencyKey: 1 }` (unique partial) |
| `expenses` | `ExpenseModel` | `expenses` | `userId`, `amountMinor`, `currency`, `date`, `merchant`, `accountId`, `categoryId`, `subcategoryId`, `paymentMethod`, `tags[]`, `receipt`, `isRecurring`, `recurrence`, `isSplit`, `groupExpenseId`, `idempotencyKey`, `importJobId`, `notes`, `deletedAt` | `{ userId: 1, date: -1, deletedAt: 1 }`, `{ userId: 1, categoryId: 1, date: -1, deletedAt: 1 }`, `{ userId: 1, accountId: 1, deletedAt: 1 }`, `{ userId: 1, idempotencyKey: 1 }` (unique partial) |
| `budgets` | `BudgetModel` | `expenses` | `userId`, `categoryId`, `monthKey`, `limitMinor`, `currency`, `alertThresholdPercent`, `alerted80Month`, `alerted100Month`, `deletedAt` | `{ userId: 1, categoryId: 1, monthKey: 1 }` (unique partial `{ deletedAt: null }`) |
| `bills` | `BillModel` | `bills` | `userId`, `name`, `normalizedName`, `type`, `amount`, `amountType`, `currency`, `frequency`, `customIntervalDays`, `dueDay`, `dueDate`, `reminderDaysBefore[]`, `accountId`, `categoryId`, `autoPay`, `status`, `startDate`, `endDate`, `provider`, `notes`, `url`, `priceHistory[]`, `dueDateOverrides[]`, `isDemo`, `deletedAt` | `{ userId: 1, deletedAt: 1, status: 1, type: 1 }`, `{ userId: 1, deletedAt: 1, normalizedName: 1 }`, `{ deletedAt: 1, status: 1, dueDay: 1 }`, `{ deletedAt: 1, status: 1, dueDate: 1 }`, `{ userId: 1, isDemo: 1, deletedAt: 1 }` |
| `bill_payments` | `BillPaymentModel` | `bills` | `userId`, `billId`, `dueDate`, `dueDateKey`, `paidDate`, `amount`, `currency`, `expenseId`, `status` (`upcoming \| paid \| overdue \| skipped`), `snoozedUntil`, `notes`, `deletedAt` | `{ userId: 1, billId: 1, dueDateKey: 1 }` (unique partial `{ deletedAt: null }`), `{ userId: 1, billId: 1, deletedAt: 1, dueDate: -1 }`, `{ userId: 1, status: 1, deletedAt: 1, dueDate: 1 }` |
| `groups` | `GroupModel` | `groups` | `userId`, `name`, `currency`, `members[]`, `invites[]`, `deletedAt` | `{ 'members.userId': 1, deletedAt: 1 }`, `{ 'invites.tokenHash': 1 }` |
| `group_expenses` | `GroupExpenseModel` | `groups` | `groupId`, `userId`, `description`, `amountMinor`, `currency`, `paidByMemberId`, `splitType`, `splits[]`, `date`, `deletedAt` | `{ groupId: 1, date: -1, deletedAt: 1 }` |
| `group_settlements` | `GroupSettlementModel` | `groups` | `groupId`, `userId`, `fromMemberId`, `toMemberId`, `amountMinor`, `currency`, `date`, `note`, `deletedAt` | `{ groupId: 1, date: -1, deletedAt: 1 }` |
| `group_activities` | `GroupActivityModel` | `groups` | `groupId`, `userId`, `action`, `summary`, `diff`, `createdAt` | `{ groupId: 1, createdAt: -1 }` |
| `loans` | `LoanModel` | `loans` | `userId`, `direction`, `counterpartyName`, `counterpartyEmail`, `counterpartyPhone`, `principalMinor`, `interestType`, `interestRateBps`, `emiFrequency`, `dueDate`, `status`, `currency`, `notes`, `deletedAt` | `{ userId: 1, direction: 1, status: 1, deletedAt: 1 }`, `{ deletedAt: 1, dueDate: 1 }` |
| `loan_payments` | `LoanPaymentModel` | `loans` | `userId`, `loanId`, `amountMinor`, `principalPortionMinor`, `interestPortionMinor`, `date`, `syncedAccountId`, `syncedRecordId`, `deletedAt` | `{ userId: 1, loanId: 1, date: -1, deletedAt: 1 }` |
| `loan_notifications` | `LoanNotificationModel` | `loans` | `userId`, `loanId`, `type`, `message`, `readAt`, `deletedAt` | `{ userId: 1, readAt: 1, createdAt: -1 }` |
| `investment_holdings` | `HoldingModel` | `investments` | `userId`, `assetType`, `symbol`, `name`, `exchange`, `quantity`, `avgBuyPriceMinor`, `investedMinor`, `realizedPnlMinor`, `currency`, `fixedReturnConfig`, `sipConfig`, `lossAlertPercent`, `deletedAt` | `{ userId: 1, assetType: 1, deletedAt: 1 }`, `{ userId: 1, symbol: 1, deletedAt: 1 }` |
| `investment_transactions` | `InvestmentTransactionModel` | `investments` | `userId`, `holdingId`, `type`, `quantity`, `priceMinor`, `feesMinor`, `totalMinor`, `date`, `accountId`, `deletedAt` | `{ userId: 1, holdingId: 1, date: -1, deletedAt: 1 }` |
| `price_snapshots` | `PriceSnapshotModel` | `investments` | `assetType`, `symbol`, `currency`, `priceMinor`, `changePercent`, `source`, `fetchedAt` | `{ assetType: 1, symbol: 1, currency: 1 }` (unique) |
| `investment_watchlist` | `WatchlistModel` | `investments` | `userId`, `assetType`, `symbol`, `name`, `targetPriceMinor`, `deletedAt` | `{ userId: 1, symbol: 1, deletedAt: 1 }` |
| `investment_alerts` | `InvestmentAlertModel` | `investments` | `userId`, `holdingId`, `type`, `message`, `acknowledgedAt`, `deletedAt` | `{ userId: 1, acknowledgedAt: 1, createdAt: -1 }` |
| `ai_conversations` | `ConversationModel` | `advisor` | `userId`, `title`, `lastMessageAt`, `deletedAt` | `{ userId: 1, lastMessageAt: -1, deletedAt: 1 }` |
| `ai_messages` | `MessageModel` | `advisor` | `userId`, `conversationId`, `role`, `content`, `provider`, `deletedAt` | `{ userId: 1, conversationId: 1, createdAt: 1 }` |
| `ai_insights` | `InsightModel` | `advisor` | `userId`, `category`, `severity`, `title`, `what`, `why`, `where`, `actionRoute`, `readAt`, `dismissedAt`, `deletedAt` | `{ userId: 1, createdAt: -1, deletedAt: 1 }` |
| `financial_goals` | `GoalModel` | `advisor` | `userId`, `name`, `targetMinor`, `currentMinor`, `targetDate`, `monthlyContributionMinor`, `priority`, `aiPlan`, `deletedAt` | `{ userId: 1, targetDate: 1, deletedAt: 1 }` |
| `import_jobs` | `ImportJobModel` | `import-export` | `userId`, `fileName`, `moduleType`, `status`, `counts`, `createdIds[]`, `undoneAt`, `deletedAt` | `{ userId: 1, createdAt: -1, deletedAt: 1 }` |
| `google_connections` | `GoogleConnectionModel` | `google-sheets` | `userId`, `email`, `encryptedRefreshToken`, `spreadsheetId`, `spreadsheetUrl`, `selectedModules[]`, `autoDailySync`, `lastSyncedAt`, `status`, `deletedAt` | `{ userId: 1 }` (unique partial `{ deletedAt: null }`), `{ autoDailySync: 1, status: 1, deletedAt: 1 }` |
| `documents` | `DocumentModel` | `documents` | `userId`, `title`, `type`, `tags[]`, `linkedEntity { type, id }`, `file { url, storageKey, storageProvider, name, size, mimeType }`, `expiryDate`, `expiryReminderSentAt`, `notes`, `deletedAt` | `{ userId: 1, deletedAt: 1, createdAt: -1 }`, `{ userId: 1, type: 1, deletedAt: 1 }`, `{ userId: 1, tags: 1, deletedAt: 1 }`, `{ userId: 1, 'linkedEntity.type': 1, 'linkedEntity.id': 1, deletedAt: 1 }`, `{ deletedAt: 1, expiryDate: 1 }` |
| `contact_messages` | `ContactMessageModel` | `marketing` | `name`, `email`, `subject`, `message`, `ipAddress`, `userAgent`, `status` (`new \| reviewed \| replied`), `deletedAt` | `{ status: 1, createdAt: -1 }`, `{ email: 1, createdAt: -1 }` |
| `newsletter_subscribers` | `SubscriberModel` | `marketing` | `email`, `status` (`pending \| active \| unsubscribed`), `source`, `confirmTokenHash`, `unsubscribeTokenHash`, `confirmedAt`, `unsubscribedAt`, `deletedAt` | `{ email: 1 }` (unique), `{ confirmTokenHash: 1 }` (sparse), `{ unsubscribeTokenHash: 1 }` (sparse), `{ status: 1, createdAt: -1 }` |
| `saved_reports` | `SavedReportModel` | `reports` | `userId`, `name`, `description`, `reportType`, `config { datePreset, from, to, financialYearStart, compare, groupBy, metric, dataSource, chartType, filters }`, `isPinned`, `deletedAt` | `{ userId: 1, deletedAt: 1, isPinned: -1, updatedAt: -1 }`, `{ userId: 1, deletedAt: 1, reportType: 1 }` |
| `report_schedules` | `ReportScheduleModel` | `reports` | `userId`, `name`, `reportType`, `savedReportId`, `frequency` (`weekly \| monthly`), `dayOfWeek`, `dayOfMonth`, `recipientEmail`, `config`, `active`, `lastRunAt`, `nextRunAt`, `lastStatus`, `deletedAt` | `{ userId: 1, deletedAt: 1, active: 1, createdAt: -1 }`, `{ active: 1, deletedAt: 1, nextRunAt: 1 }` |
| `report_share_links` | `ReportShareLinkModel` | `reports` | `userId`, `tokenHash`, `title`, `reportType`, `config`, `expiresAt`, `revokedAt`, `viewCount`, `deletedAt` | `{ tokenHash: 1 }` (unique), `{ expiresAt: 1 }` (TTL `0`), `{ userId: 1, deletedAt: 1, createdAt: -1 }` |
| `assets` | `AssetModel` | `networth` | `userId`, `name`, `type` (`property \| vehicle \| gold_physical \| jewellery \| gadget \| business \| cash_hold \| other`), `currency`, `purchaseDate`, `purchaseValue`, `currentValue`, `depreciationRate`, `appreciationRate`, `notes`, `documents[]`, `valuationHistory[]`, `lastValuedAt`, `aiValuationReminderEnabled`, `lastValuationReminderAt`, `isDemo`, `deletedAt` | `{ userId: 1, deletedAt: 1, type: 1 }`, `{ userId: 1, deletedAt: 1, currentValue: -1 }`, `{ deletedAt: 1, aiValuationReminderEnabled: 1, lastValuedAt: 1 }`, `{ userId: 1, isDemo: 1, deletedAt: 1 }` |
| `liabilities` | `LiabilityModel` | `networth` | `userId`, `name`, `type` (`home_loan \| car_loan \| personal_loan \| credit_card \| other`), `currency`, `outstanding`, `interestRate`, `emi`, `linkedLoanId`, `lenderName`, `notes`, `isDemo`, `deletedAt` | `{ userId: 1, deletedAt: 1, type: 1 }`, `{ userId: 1, deletedAt: 1, outstanding: -1 }`, `{ userId: 1, linkedLoanId: 1, deletedAt: 1 }`, `{ userId: 1, isDemo: 1, deletedAt: 1 }` |
| `net_worth_snapshots` | `NetWorthSnapshotModel` | `networth` | `userId`, `monthKey`, `snapshotDate`, `currency`, `accountsMinor`, `creditCardDebtMinor`, `investmentsMinor`, `assetsMinor`, `liabilitiesMinor`, `borrowedLoansMinor`, `totalAssetsMinor`, `totalLiabilitiesMinor`, `netWorthMinor`, `assetBreakdown[]`, `source` (`cron \| manual \| live`), `deletedAt` | `{ userId: 1, monthKey: 1 }` (unique partial `{ deletedAt: null }`), `{ userId: 1, deletedAt: 1, monthKey: -1 }` |
| `audit_logs` | `AuditLogModel` | `activity` | `userId`, `entity`, `entityId`, `entityLabel`, `action` (`create \| update \| delete \| restore \| login \| export \| import`), `before`, `after`, `changes[]`, `ipHash` (HMAC-SHA256), `userAgent`, `createdAt` | `{ userId: 1, createdAt: -1 }`, `{ userId: 1, entity: 1, entityId: 1, createdAt: -1 }`, `{ userId: 1, entity: 1, createdAt: -1 }`, `{ userId: 1, action: 1, createdAt: -1 }` |
| `help_article_votes` | `HelpArticleVoteModel` | `support` | `userId`, `slug`, `helpful`, `deletedAt`, `createdAt`, `updatedAt` | `{ userId: 1, slug: 1 }` (unique), `{ slug: 1, helpful: 1, deletedAt: 1 }` |
| `feedback` | `FeedbackModel` | `support` | `userId`, `userEmail`, `userName`, `type` (`bug \| idea \| question`), `message`, `currentPage`, `appVersion`, `userAgent`, `screenshot { name, url, mimeType, sizeBytes, provider }`, `status` (`new \| reviewed \| resolved`), `emailSentAt`, `deletedAt` | `{ userId: 1, deletedAt: 1, createdAt: -1 }`, `{ status: 1, type: 1, createdAt: -1 }` |
| `feature_flags` | `FeatureFlagsModel` | `admin` | `key` (`'global'`), `showPricingPage`, `signupsOpen`, `aiEnabled`, `maintenanceMode`, `maintenanceMessage`, `updatedBy`, `updatedAt` | `{ key: 1 }` (unique) |
| `announcements` | `AnnouncementModel` | `admin` | `title`, `message`, `severity` (`info \| warning \| critical \| success`), `ctaLabel`, `ctaUrl`, `active`, `dismissible`, `startsAt`, `endsAt`, `createdBy`, `deletedAt` | `{ active: 1, deletedAt: 1, createdAt: -1 }` |
| `email_logs` | `EmailLogModel` | `admin` | `to`, `subject`, `template`, `status` (`sent \| failed \| retrying`), `messageId`, `errorMessage`, `retryCount`, `lastAttemptAt`, `createdAt` | `{ status: 1, createdAt: -1 }`, `{ createdAt: -1 }` |
| `cron_job_runs` | `CronJobRunModel` | `admin` | `jobKey`, `path`, `schedule`, `status` (`running \| success \| failed`), `trigger` (`cron \| manual`), `triggeredBy`, `durationMs`, `summary`, `errorMessage`, `startedAt`, `finishedAt` | `{ jobKey: 1, startedAt: -1 }`, `{ startedAt: -1 }` |
| `ai_usage_logs` | `AiUsageLogModel` | `admin` | `userId`, `provider`, `aiModel`, `operation`, `status` (`success \| failed \| cached`), `keyIndex`, `durationMs`, `estimatedCostUsd`, `errorMessage`, `monthKey`, `createdAt` | `{ monthKey: 1, provider: 1, createdAt: -1 }`, `{ monthKey: 1, userId: 1 }`, `{ monthKey: 1, keyIndex: 1 }` |




---

## Privacy & Data Rights Collections (v1.9.0+)

### `consent_records` (`ConsentRecordModel`)
- Fields: `userId`, `category` (`terms` | `privacy` | `cookies_analytics` | `marketing_email`), `version`, `granted`, `source`, `ipHash`, `userAgent`, `recordedAt`, `deletedAt`.
- Indexes: `{ userId: 1, category: 1, recordedAt: -1 }`.

### `account_deletion_requests` (`AccountDeletionRequestModel`)
- Fields: `userId`, `status` (`scheduled` | `cancelled` | `completed`), `reason`, `requestedAt`, `scheduledPurgeAt` (7 days post-request), `cancelledAt`, `completedAt`, `cancelTokenHash` (SHA-256), `deletedAt`.
- Indexes: `{ userId: 1, status: 1 }`, `{ status: 1, scheduledPurgeAt: 1 }`, `{ cancelTokenHash: 1 }`.

---

## Insights Studio & Custom Dashboard Collections (v1.10.0+)

| Collection | Model | Module | Key Fields | Indexes |
| --- | --- | --- | --- | --- |
| `chart_definitions` | `ChartDefinitionModel` | `insights` | `userId`, `name`, `description`, `source`, `chartType`, `dimensions[]`, `metrics[]`, `groupBy`, `timeGrain`, `dateRange`, `filters`, `sort`, `limit`, `comparison`, `calculatedFields[]`, `options`, `tags[]`, `isFavorite`, `version`, `deletedAt` | `{ userId: 1, deletedAt: 1, updatedAt: -1 }`, `{ userId: 1, deletedAt: 1, source: 1 }`, `{ userId: 1, deletedAt: 1, isFavorite: -1, updatedAt: -1 }`, `{ userId: 1, deletedAt: 1, tags: 1 }` |
| `chart_versions` | `ChartVersionModel` | `insights` | `userId`, `chartId`, `version`, `snapshot`, `note`, `createdAt` | `{ userId: 1, chartId: 1, version: -1 }` (unique) |
| `dashboard_layouts` | `DashboardLayoutModel` | `insights` | `userId`, `name`, `isDefault`, `widgets[{ id, kind, refId, x, y, w, h, order, titleOverride, rangeMode, refreshSeconds, hidden }]`, `breakpoints`, `deletedAt` | `{ userId: 1, deletedAt: 1, isDefault: -1, createdAt: 1 }`, `{ userId: 1, 'widgets.kind': 1, 'widgets.refId': 1, deletedAt: 1 }` |
| `chart_share_links` | `ChartShareLinkModel` | `insights` | `userId`, `chartId`, `tokenHash`, `expiresAt`, `revokedAt`, `viewCount`, `deletedAt` | `{ tokenHash: 1 }` (unique), `{ expiresAt: 1 }` (TTL `0`), `{ userId: 1, chartId: 1, deletedAt: 1 }` |
| `insight_reports` | `InsightReportModel` | `insights` | `userId`, `name`, `description`, `blocks[{ id, kind, chartId, title, body, span }]`, `scheduleFrequency`, `deletedAt` | `{ userId: 1, deletedAt: 1, updatedAt: -1 }` |


import { CACHE_KEYS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import {
  GOOGLE_SHEETS_SCOPES,
  GOOGLE_SHEETS_SPREADSHEET_TITLE,
  GOOGLE_SHEETS_SYNC_MODULES,
  GOOGLE_SHEETS_TAB_NAMES,
  type GoogleSheetsSyncModule,
  type GoogleSyncTrigger,
} from '@/constants/google-sheets';
import { decryptSecret, encryptSecret } from '@/lib/crypto';
import { AppError, ExternalServiceError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { fromMinor, toMinor } from '@/lib/money';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheDelete } from '@/lib/redis';
import { AccountModel, BalanceAdjustmentModel, TransferModel } from '@/modules/accounts/model';
import { auditService } from '@/modules/activity/service';
import { UserModel } from '@/modules/auth/model';
import { CategoryModel } from '@/modules/categories/model';
import { normalizeMerchantKey } from '@/modules/expenses/calculations';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { GroupExpenseModel, GroupModel } from '@/modules/groups/model';
import { normalizeLookupKey } from '@/modules/import-export/mapper';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel } from '@/modules/investments/model';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';
import firebaseAppletConfig from '../../../firebase-applet-config.json';
import { computeBalanceReconciliationPlan, type SheetAccountBalanceRow } from './balance-reconcile';
import type { GoogleConnectionDocument } from './model';
import {
  buildGoogleSheetsAuthorizeUrl,
  consumeGoogleSheetsOAuthState,
  createGoogleSheetsOAuthState,
  createSheetsAuthClient,
  exchangeGoogleSheetsCode,
  getGoogleSheetsRedirectUri,
  isGoogleSheetsOAuthConfigured,
  revokeGoogleRefreshToken,
} from './oauth';
import { googleConnectionRepository } from './repository';
import type {
  ConfirmedAccountBalanceInput,
  GoogleBalanceAdjustmentItemDTO,
  GoogleBalanceCheckSummaryDTO,
  GoogleConnectionStatusDTO,
  GoogleSyncResultDTO,
  UpdateGoogleSettingsInput,
} from './schema';
import {
  isGoogleTokenRevokedError,
  readSheetAccountBalances,
  syncDatasetsToGoogleSheets,
  type GoogleSheetModuleDataset,
} from './sheets-engine';

function isoDateOnly(value: Date | string | null | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function isWorkspacePopupConfigured(): boolean {
  const cfg = firebaseAppletConfig as { apiKey?: string; authDomain?: string } | undefined;
  return Boolean(cfg?.apiKey && cfg?.authDomain);
}

function getCurrentMonthMeta(now: Date = new Date()): {
  monthKey: string;
  daysLeftInMonth: number;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const daysLeftInMonth = Math.max(0, lastDayOfMonth - now.getUTCDate());
  return { monthKey, daysLeftInMonth };
}

function toStatusDto(doc: GoogleConnectionDocument | null): GoogleConnectionStatusDTO {
  const connected = doc?.status === 'connected' || doc?.status === 'syncing';
  const selectedModules =
    doc?.selectedModules && doc.selectedModules.length > 0
      ? doc.selectedModules
      : [...GOOGLE_SHEETS_SYNC_MODULES];

  const { monthKey, daysLeftInMonth } = getCurrentMonthMeta();
  const monthlySyncTarget =
    typeof doc?.monthlySyncTarget === 'number' && doc.monthlySyncTarget >= 1
      ? Math.trunc(doc.monthlySyncTarget)
      : 1;
  const monthlySyncCount =
    doc?.monthlySyncMonthKey === monthKey && typeof doc.monthlySyncCount === 'number'
      ? Math.max(0, Math.trunc(doc.monthlySyncCount))
      : 0;
  const monthlySyncRemaining = Math.max(0, monthlySyncTarget - monthlySyncCount);

  return {
    connected,
    status: doc?.status ?? 'disconnected',
    authMode: doc ? doc.authMode : null,
    hasOfflineRefreshToken: Boolean(doc?.encryptedRefreshToken),
    email: doc?.email ?? null,
    spreadsheetId: doc?.spreadsheetId ?? null,
    spreadsheetUrl: doc?.spreadsheetUrl ?? null,
    spreadsheetTitle: GOOGLE_SHEETS_SPREADSHEET_TITLE,
    selectedModules,
    autoDailySync: Boolean(doc?.autoDailySync),
    monthlySyncTarget,
    monthlySyncCount,
    monthlySyncRemaining,
    daysLeftInMonth,
    lastSyncedAt: doc?.lastSyncedAt ? doc.lastSyncedAt.toISOString() : null,
    lastSyncSummary: doc?.lastSyncSummary
      ? {
          rowsWritten: doc.lastSyncSummary.rowsWritten,
          tabsSynced: doc.lastSyncSummary.tabsSynced,
          durationMs: doc.lastSyncSummary.durationMs,
          triggeredBy: doc.lastSyncSummary.triggeredBy,
        }
      : null,
    lastError: doc?.lastError ?? null,
    oauthServerConfigured: isGoogleSheetsOAuthConfigured(),
    workspacePopupAvailable: isWorkspacePopupConfigured(),
    redirectUri: getGoogleSheetsRedirectUri(),
    scopes: [...GOOGLE_SHEETS_SCOPES],
  };
}

/**
 * Loads user-scoped financial records across all requested modules and shapes them
 * into typed sheet matrices with major-unit decimal amounts and UTC ISO dates.
 */
async function buildModuleDatasets(
  userId: string,
  modules: readonly GoogleSheetsSyncModule[],
  workspaceCurrency: string,
): Promise<GoogleSheetModuleDataset[]> {
  const [accounts, categories] = await Promise.all([
    AccountModel.find({ userId, deletedAt: null }).sort({ sortOrder: 1, name: 1 }).lean().exec(),
    CategoryModel.find({ userId, deletedAt: null }).sort({ type: 1, name: 1 }).lean().exec(),
  ]);

  const accountNameById = new Map<string, string>(accounts.map((a) => [String(a._id), a.name]));
  const categoryNameById = new Map<string, string>(categories.map((c) => [String(c._id), c.name]));

  const datasets: GoogleSheetModuleDataset[] = [];

  for (const mod of modules) {
    switch (mod) {
      case 'income': {
        const docs = await IncomeModel.find({ userId, deletedAt: null })
          .sort({ date: -1 })
          .lean()
          .exec();
        datasets.push({
          module: 'income',
          tabName: GOOGLE_SHEETS_TAB_NAMES.income,
          columns: [
            { header: 'Date', kind: 'date' },
            { header: 'Source / Title', kind: 'text' },
            { header: 'Amount', kind: 'money' },
            { header: 'Currency', kind: 'text' },
            { header: 'Account', kind: 'text' },
            { header: 'Category', kind: 'text' },
            { header: 'Status', kind: 'text' },
            { header: 'Tags', kind: 'text' },
            { header: 'Notes', kind: 'text' },
            { header: 'Recurring', kind: 'text' },
            { header: 'Frequency', kind: 'text' },
          ],
          rows: docs.map((d) => [
            isoDateOnly(d.date),
            d.title,
            fromMinor(d.amount, d.currency),
            d.currency,
            accountNameById.get(d.accountId) ?? d.accountId,
            categoryNameById.get(d.categoryId) ?? d.categoryId,
            d.status,
            (d.tags ?? []).join(', '),
            d.notes ?? '',
            d.isRecurring ? 'true' : 'false',
            d.recurrenceRule?.frequency ?? '',
          ]),
        });
        break;
      }

      case 'expenses': {
        const docs = await ExpenseModel.find({ userId, deletedAt: null })
          .sort({ date: -1 })
          .lean()
          .exec();
        datasets.push({
          module: 'expenses',
          tabName: GOOGLE_SHEETS_TAB_NAMES.expenses,
          columns: [
            { header: 'Date', kind: 'date' },
            { header: 'Merchant', kind: 'text' },
            { header: 'Amount', kind: 'money' },
            { header: 'Currency', kind: 'text' },
            { header: 'Account', kind: 'text' },
            { header: 'Category', kind: 'text' },
            { header: 'Payment Method', kind: 'text' },
            { header: 'Tags', kind: 'text' },
            { header: 'Notes', kind: 'text' },
            { header: 'Sub-Category', kind: 'text' },
            { header: 'Recurring', kind: 'text' },
            { header: 'Frequency', kind: 'text' },
          ],
          rows: docs.map((d) => [
            isoDateOnly(d.date),
            d.merchant,
            fromMinor(d.amount, d.currency),
            d.currency,
            accountNameById.get(d.accountId) ?? d.accountId,
            categoryNameById.get(d.categoryId) ?? d.categoryId,
            d.paymentMethod,
            (d.tags ?? []).join(', '),
            d.notes ?? '',
            d.subCategoryId ? (categoryNameById.get(d.subCategoryId) ?? d.subCategoryId) : '',
            d.isRecurring ? 'true' : 'false',
            d.recurrenceRule?.frequency ?? '',
          ]),
        });
        break;
      }

      case 'accounts': {
        datasets.push({
          module: 'accounts',
          tabName: GOOGLE_SHEETS_TAB_NAMES.accounts,
          columns: [
            { header: 'Account Name', kind: 'text' },
            { header: 'Account Type', kind: 'text' },
            { header: 'Currency', kind: 'text' },
            { header: 'Opening Balance', kind: 'money' },
            { header: 'Current Balance', kind: 'money' },
            { header: 'Bank / Institution', kind: 'text' },
            { header: 'Last 4 Digits', kind: 'text' },
            { header: 'Credit Limit', kind: 'money' },
            { header: 'Minimum Balance', kind: 'money' },
            { header: 'Billing Day', kind: 'number' },
            { header: 'Due Day', kind: 'number' },
            { header: 'Archived', kind: 'text' },
          ],
          rows: accounts.map((a) => [
            a.name,
            a.type,
            a.currency,
            fromMinor(a.openingBalance, a.currency),
            fromMinor(a.currentBalance, a.currency),
            a.bankName ?? '',
            a.last4 ?? '',
            a.creditLimit !== null && a.creditLimit !== undefined
              ? fromMinor(a.creditLimit, a.currency)
              : '',
            a.minimumBalance !== null && a.minimumBalance !== undefined
              ? fromMinor(a.minimumBalance, a.currency)
              : '',
            a.billingDay ?? '',
            a.dueDay ?? '',
            a.isArchived ? 'true' : 'false',
          ]),
        });
        break;
      }

      case 'categories': {
        datasets.push({
          module: 'categories',
          tabName: GOOGLE_SHEETS_TAB_NAMES.categories,
          columns: [
            { header: 'Category Name', kind: 'text' },
            { header: 'Type', kind: 'text' },
            { header: 'Monthly Budget', kind: 'money' },
            { header: 'Icon', kind: 'text' },
            { header: 'Color', kind: 'text' },
            { header: 'Parent Category', kind: 'text' },
            { header: 'Archived', kind: 'text' },
          ],
          rows: categories.map((c) => [
            c.name,
            c.type,
            c.budget !== null && c.budget !== undefined
              ? fromMinor(c.budget, workspaceCurrency as CurrencyCode)
              : '',
            c.icon,
            c.color,
            c.parentId ? (categoryNameById.get(c.parentId) ?? '') : '',
            c.isArchived ? 'true' : 'false',
          ]),
        });
        break;
      }

      case 'loans': {
        const [docs, paymentsAgg] = await Promise.all([
          LoanModel.find({ userId, deletedAt: null }).sort({ startDate: -1 }).lean().exec(),
          LoanPaymentModel.aggregate<{ _id: string; paid: number }>([
            { $match: { userId, deletedAt: null } },
            { $group: { _id: '$loanId', paid: { $sum: '$amount' } } },
          ]).exec(),
        ]);
        const paidByLoanId = new Map<string, number>(
          paymentsAgg.map((row) => [String(row._id), Math.trunc(row.paid ?? 0)]),
        );
        datasets.push({
          module: 'loans',
          tabName: GOOGLE_SHEETS_TAB_NAMES.loans,
          columns: [
            { header: 'Direction', kind: 'text' },
            { header: 'Counterparty Name', kind: 'text' },
            { header: 'Principal', kind: 'money' },
            { header: 'Currency', kind: 'text' },
            { header: 'Interest Type', kind: 'text' },
            { header: 'Interest Rate (%)', kind: 'number' },
            { header: 'Start Date', kind: 'date' },
            { header: 'Due Date', kind: 'date' },
            { header: 'Status', kind: 'text' },
            { header: 'Email', kind: 'text' },
            { header: 'Phone', kind: 'text' },
            { header: 'Notes', kind: 'text' },
            { header: 'Paid Amount', kind: 'money' },
            { header: 'Outstanding', kind: 'money' },
            { header: 'EMI Amount', kind: 'money' },
            { header: 'EMI Frequency', kind: 'text' },
            { header: 'Total Installments', kind: 'number' },
            { header: 'Notify on Overdue', kind: 'text' },
          ],
          rows: docs.map((l) => {
            const paidMinor = paidByLoanId.get(String(l._id)) ?? 0;
            const outstandingMinor = Math.max(0, l.principal - paidMinor);
            return [
              l.direction,
              l.counterparty.name,
              fromMinor(l.principal, l.currency),
              l.currency,
              l.interestType,
              l.interestRate,
              isoDateOnly(l.startDate),
              isoDateOnly(l.dueDate),
              l.status,
              l.counterparty.email ?? '',
              l.counterparty.phone ?? '',
              l.notes ?? '',
              fromMinor(paidMinor, l.currency),
              fromMinor(outstandingMinor, l.currency),
              l.emi ? fromMinor(l.emi.amount, l.currency) : '',
              l.emi?.frequency ?? '',
              l.emi?.totalInstallments ?? '',
              l.notifyCounterpartyOnOverdue ? 'true' : 'false',
            ];
          }),
        });
        break;
      }

      case 'investments': {
        const docs = await HoldingModel.find({ userId, deletedAt: null })
          .sort({ symbol: 1 })
          .lean()
          .exec();
        datasets.push({
          module: 'investments',
          tabName: GOOGLE_SHEETS_TAB_NAMES.investments,
          columns: [
            { header: 'Asset Type', kind: 'text' },
            { header: 'Symbol / Ticker', kind: 'text' },
            { header: 'Holding Name', kind: 'text' },
            { header: 'Exchange', kind: 'text' },
            { header: 'Quantity', kind: 'number' },
            { header: 'Avg Buy Price', kind: 'money' },
            { header: 'Invested Value', kind: 'money' },
            { header: 'Currency', kind: 'text' },
            { header: 'Account', kind: 'text' },
            { header: 'Notes', kind: 'text' },
            { header: 'Annual Rate (%)', kind: 'number' },
            { header: 'Start Date', kind: 'date' },
            { header: 'Maturity Date', kind: 'date' },
            { header: 'Compounding', kind: 'text' },
            { header: 'Monthly Installment', kind: 'money' },
            { header: 'SIP Amount', kind: 'money' },
            { header: 'SIP Frequency', kind: 'text' },
            { header: 'SIP Day', kind: 'number' },
            { header: 'SIP Active', kind: 'text' },
            { header: 'Loss Alert (%)', kind: 'number' },
            { header: 'Auto-Post Income', kind: 'text' },
          ],
          rows: docs.map((h) => {
            const avgMajor = fromMinor(h.avgBuyPrice, h.currency);
            const investedMajor = Number((avgMajor * h.quantity).toFixed(2));
            return [
              h.assetType,
              h.symbol,
              h.name,
              h.exchange,
              h.quantity,
              avgMajor,
              investedMajor,
              h.currency,
              h.accountId ? (accountNameById.get(h.accountId) ?? h.accountId) : '',
              h.notes ?? '',
              h.fixedReturn?.annualRatePercent ?? '',
              isoDateOnly(h.fixedReturn?.startDate),
              isoDateOnly(h.fixedReturn?.maturityDate),
              h.fixedReturn?.compoundingFrequency ?? '',
              h.fixedReturn?.monthlyInstallmentMinor !== null &&
              h.fixedReturn?.monthlyInstallmentMinor !== undefined
                ? fromMinor(h.fixedReturn.monthlyInstallmentMinor, h.currency)
                : '',
              h.sip ? fromMinor(h.sip.amountMinor, h.currency) : '',
              h.sip?.frequency ?? '',
              h.sip?.dayOfMonth ?? '',
              h.sip ? (h.sip.active ? 'true' : 'false') : '',
              h.lossAlertThresholdPercent ?? '',
              h.autoPostIncome ? 'true' : 'false',
            ];
          }),
        });
        break;
      }

      case 'groups': {
        const groups = await GroupModel.find({
          deletedAt: null,
          $or: [{ createdBy: userId }, { 'members.userId': userId }],
        })
          .lean()
          .exec();
        const groupIds = groups.map((g) => String(g._id));
        const groupNameById = new Map(groups.map((g) => [String(g._id), g.name]));
        const memberNameByGroupAndId = new Map<string, string>();
        for (const g of groups) {
          const gid = String(g._id);
          for (const m of g.members ?? []) {
            memberNameByGroupAndId.set(`${gid}:${m.memberId}`, m.name);
          }
        }
        const expenses =
          groupIds.length > 0
            ? await GroupExpenseModel.find({ groupId: { $in: groupIds }, deletedAt: null })
                .sort({ date: -1 })
                .lean()
                .exec()
            : [];

        datasets.push({
          module: 'groups',
          tabName: GOOGLE_SHEETS_TAB_NAMES.groups,
          columns: [
            { header: 'Date', kind: 'date' },
            { header: 'Group', kind: 'text' },
            { header: 'Expense Title', kind: 'text' },
            { header: 'Amount', kind: 'money' },
            { header: 'Currency', kind: 'text' },
            { header: 'Split Type', kind: 'text' },
            { header: 'Category', kind: 'text' },
            { header: 'Notes', kind: 'text' },
            { header: 'Paid By', kind: 'text' },
            { header: 'Splits Summary', kind: 'text' },
          ],
          rows: expenses.map((e) => {
            const paidBy = (e.paidBy ?? [])
              .map(
                (p) =>
                  `${memberNameByGroupAndId.get(`${e.groupId}:${p.memberId}`) ?? p.memberId}: ${fromMinor(p.amount, e.currency)}`,
              )
              .join('; ');
            const splitsSummary = (e.splits ?? [])
              .map(
                (s) =>
                  `${memberNameByGroupAndId.get(`${e.groupId}:${s.memberId}`) ?? s.memberId}: ${fromMinor(s.amount, e.currency)}`,
              )
              .join('; ');
            return [
              isoDateOnly(e.date),
              groupNameById.get(e.groupId) ?? e.groupId,
              e.title,
              fromMinor(e.amount, e.currency),
              e.currency,
              e.splitType,
              e.category,
              e.notes ?? '',
              paidBy,
              splitsSummary,
            ];
          }),
        });
        break;
      }

      case 'budgets': {
        const docs = await BudgetModel.find({ userId, deletedAt: null }).lean().exec();
        datasets.push({
          module: 'budgets',
          tabName: GOOGLE_SHEETS_TAB_NAMES.budgets,
          columns: [
            { header: 'Category', kind: 'text' },
            { header: 'Period', kind: 'text' },
            { header: 'Monthly Limit', kind: 'money' },
            { header: 'Alert Threshold (%)', kind: 'number' },
          ],
          rows: docs.map((b) => [
            b.categoryId ? (categoryNameById.get(b.categoryId) ?? b.categoryId) : 'Overall',
            b.period,
            fromMinor(b.amount, workspaceCurrency as CurrencyCode),
            b.alertThreshold,
          ]),
        });
        break;
      }
    }
  }

  return datasets;
}

/**
 * Confirms FinFlow account balances against both the existing Google Sheet
 * (`Accounts` / `Bank Accounts` tab) and the user's ledger movement
 * (`openingBalance + receivedIncome - expenses + transfersIn - transfersOut - fees`).
 * Whenever a mismatch is detected, automatically adds a reconciling Income or Expense
 * adjustment record, logs a BalanceAdjustment entry, updates `Account.currentBalance`,
 * and creates any brand-new account rows found in the Google Sheet.
 */
async function confirmAndReconcileAccountBalances(
  userId: string,
  sheetBalances: readonly SheetAccountBalanceRow[],
  workspaceCurrency: CurrencyCode,
  syncedAt: Date,
  confirmedAccountBalances?: readonly ConfirmedAccountBalanceInput[],
): Promise<GoogleBalanceCheckSummaryDTO> {
  const [accounts, incomeAgg, expenseAgg, transferOutAgg, transferInAgg] = await Promise.all([
    AccountModel.find({ userId, deletedAt: null }).sort({ sortOrder: 1, name: 1 }).lean().exec(),
    IncomeModel.aggregate<{ _id: string; total: number }>([
      { $match: { userId, deletedAt: null, status: 'received' } },
      { $group: { _id: '$accountId', total: { $sum: '$amount' } } },
    ]).exec(),
    ExpenseModel.aggregate<{ _id: string; total: number }>([
      { $match: { userId, deletedAt: null } },
      { $group: { _id: '$accountId', total: { $sum: '$amount' } } },
    ]).exec(),
    TransferModel.aggregate<{ _id: string; total: number }>([
      { $match: { userId, deletedAt: null } },
      {
        $group: { _id: '$fromAccountId', total: { $sum: { $add: ['$amountMinor', '$feeMinor'] } } },
      },
    ]).exec(),
    TransferModel.aggregate<{ _id: string; total: number }>([
      { $match: { userId, deletedAt: null } },
      { $group: { _id: '$toAccountId', total: { $sum: '$amountMinor' } } },
    ]).exec(),
  ]);

  const ledgerNetByAccountId = new Map<string, number>();
  const addDelta = (accountId: string, delta: number) => {
    ledgerNetByAccountId.set(accountId, (ledgerNetByAccountId.get(accountId) ?? 0) + delta);
  };

  for (const row of incomeAgg) addDelta(String(row._id), Math.trunc(row.total ?? 0));
  for (const row of expenseAgg) addDelta(String(row._id), -Math.trunc(row.total ?? 0));
  for (const row of transferOutAgg) addDelta(String(row._id), -Math.trunc(row.total ?? 0));
  for (const row of transferInAgg) addDelta(String(row._id), Math.trunc(row.total ?? 0));

  const confirmedMajorById = new Map<string, number>();
  for (const entry of confirmedAccountBalances ?? []) {
    if (entry.accountId && Number.isFinite(entry.actualBalance)) {
      confirmedMajorById.set(entry.accountId, entry.actualBalance);
    }
  }
  const confirmedBalanceByAccountId = new Map<string, number>();
  for (const acc of accounts) {
    const confirmedMajor = confirmedMajorById.get(String(acc._id));
    if (confirmedMajor !== undefined) {
      confirmedBalanceByAccountId.set(String(acc._id), toMinor(confirmedMajor, acc.currency));
    }
  }

  const plan = computeBalanceReconciliationPlan({
    accounts: accounts.map((a) => ({
      id: String(a._id),
      name: a.name,
      type: a.type,
      currency: a.currency,
      openingBalanceMinor: a.openingBalance,
      currentBalanceMinor: a.currentBalance,
    })),
    ledgerNetByAccountId,
    sheetBalances,
    confirmedBalanceByAccountId,
  });

  const needsIncomeCategory = plan.items.some((i) => i.action === 'add_income');
  const needsExpenseCategory = plan.items.some((i) => i.action === 'add_expense');

  const ensureAdjustmentCategory = async (type: 'income' | 'expense'): Promise<string> => {
    const name = 'Balance Adjustment';
    const normName = normalizeLookupKey(name);
    const existing = await CategoryModel.findOne({
      userId,
      type,
      normalizedName: normName,
      deletedAt: null,
    })
      .lean()
      .exec();
    if (existing) return String(existing._id);

    const created = await CategoryModel.create({
      userId,
      name,
      normalizedName: normName,
      type,
      icon: 'folder',
      color: type === 'income' ? 'emerald' : 'amber',
      isDefault: false,
      isArchived: false,
    });
    return String(created._id);
  };

  const incomeCatId = needsIncomeCategory ? await ensureAdjustmentCategory('income') : null;
  const expenseCatId = needsExpenseCategory ? await ensureAdjustmentCategory('expense') : null;

  const resultItems: GoogleBalanceAdjustmentItemDTO[] = [];
  let incomeAddedCount = 0;
  let expenseAddedCount = 0;
  let accountsCreated = 0;
  let totalAdjustedIncomeMinor = 0;
  let totalAdjustedExpenseMinor = 0;
  const adjustmentTags = ['google-sheets', 'balance-adjustment', 'reconciliation'];

  for (const item of plan.items) {
    if (item.action === 'add_income' && incomeCatId) {
      const amountMinor = Math.abs(item.transactionDeltaMinor);
      const sourceNote =
        item.source === 'user_confirmed'
          ? `Auto-added before Google Sheets sync to match user-confirmed balance (${fromMinor(item.targetBalanceMinor, item.currency)} ${item.currency}).`
          : item.source === 'sheet_mismatch'
            ? `Auto-added during Google Sheets sync to match sheet balance (${fromMinor(item.targetBalanceMinor, item.currency)} ${item.currency}).`
            : `Auto-added during Google Sheets sync to reconcile account balance drift (${fromMinor(item.targetBalanceMinor, item.currency)} ${item.currency}).`;

      await IncomeModel.create({
        userId,
        accountId: item.accountId,
        categoryId: incomeCatId,
        amount: amountMinor,
        currency: item.currency,
        date: syncedAt,
        title: `Balance Adjustment (${item.accountName})`.slice(0, 120),
        notes: sourceNote,
        tags: adjustmentTags,
        status: 'received',
        attachments: [],
        isRecurring: false,
      });

      incomeAddedCount += 1;
      totalAdjustedIncomeMinor += amountMinor;
    } else if (item.action === 'add_expense' && expenseCatId) {
      const amountMinor = Math.abs(item.transactionDeltaMinor);
      const merchant = `Balance Adjustment (${item.accountName})`.slice(0, 120);
      const sourceNote =
        item.source === 'user_confirmed'
          ? `Auto-added before Google Sheets sync to match user-confirmed balance (${fromMinor(item.targetBalanceMinor, item.currency)} ${item.currency}).`
          : item.source === 'sheet_mismatch'
            ? `Auto-added during Google Sheets sync to match sheet balance (${fromMinor(item.targetBalanceMinor, item.currency)} ${item.currency}).`
            : `Auto-added during Google Sheets sync to reconcile account balance drift (${fromMinor(item.targetBalanceMinor, item.currency)} ${item.currency}).`;

      await ExpenseModel.create({
        userId,
        accountId: item.accountId,
        categoryId: expenseCatId,
        subCategoryId: null,
        amount: amountMinor,
        currency: item.currency,
        date: syncedAt,
        merchant,
        normalizedMerchant: normalizeMerchantKey(merchant),
        notes: sourceNote,
        tags: adjustmentTags,
        paymentMethod: 'other',
        attachments: [],
        isRecurring: false,
        isSplit: false,
        groupExpenseId: null,
      });

      expenseAddedCount += 1;
      totalAdjustedExpenseMinor += amountMinor;
    }

    if (item.accountBalanceDeltaMinor !== 0) {
      await AccountModel.updateOne(
        { _id: item.accountId, userId, deletedAt: null },
        { $set: { currentBalance: item.targetBalanceMinor } },
      ).exec();

      await BalanceAdjustmentModel.create({
        userId,
        accountId: item.accountId,
        previousBalanceMinor: item.previousBalanceMinor,
        newBalanceMinor: item.targetBalanceMinor,
        deltaMinor: item.accountBalanceDeltaMinor,
        reason: `Google Sheets sync balance confirmation (${item.source})`,
        performedAt: syncedAt,
      });
    }

    resultItems.push({
      accountId: item.accountId,
      accountName: item.accountName,
      currency: item.currency,
      previousBalance: fromMinor(item.previousBalanceMinor, item.currency),
      ledgerBalance: fromMinor(item.ledgerBalanceMinor, item.currency),
      sheetBalance:
        item.sheetBalanceMinor !== null ? fromMinor(item.sheetBalanceMinor, item.currency) : null,
      finalBalance: fromMinor(item.targetBalanceMinor, item.currency),
      delta: fromMinor(item.transactionDeltaMinor, item.currency),
      source: item.source,
      action: item.action,
    });
  }

  // Create any brand-new accounts found in the Google Sheet Accounts tab
  for (const sheetAcc of plan.newAccountsFromSheet) {
    const openingMinor = sheetAcc.openingBalanceMinor ?? sheetAcc.currentBalanceMinor;
    const created = await AccountModel.create({
      userId,
      name: sheetAcc.name,
      type: sheetAcc.type,
      bankName: sheetAcc.bankName,
      last4: sheetAcc.last4,
      currency: sheetAcc.currency,
      openingBalance: openingMinor,
      currentBalance: sheetAcc.currentBalanceMinor,
      creditLimit: sheetAcc.creditLimitMinor,
      color: 'sky',
      icon: 'landmark',
      isDefault: false,
      isArchived: false,
    });
    const createdId = String(created._id);
    accountsCreated += 1;

    // If sheet opening and current balances differ, record the difference as an adjustment entry too
    const initialDelta = sheetAcc.currentBalanceMinor - openingMinor;
    if (initialDelta > 0) {
      const catId = incomeCatId ?? (await ensureAdjustmentCategory('income'));
      await IncomeModel.create({
        userId,
        accountId: createdId,
        categoryId: catId,
        amount: initialDelta,
        currency: sheetAcc.currency,
        date: syncedAt,
        title: `Opening Adjustment (${sheetAcc.name})`.slice(0, 120),
        notes: 'Auto-added when importing new account from Google Sheets to match current balance.',
        tags: adjustmentTags,
        status: 'received',
        attachments: [],
        isRecurring: false,
      });
      incomeAddedCount += 1;
      totalAdjustedIncomeMinor += initialDelta;
    } else if (initialDelta < 0) {
      const catId = expenseCatId ?? (await ensureAdjustmentCategory('expense'));
      const merchant = `Opening Adjustment (${sheetAcc.name})`.slice(0, 120);
      await ExpenseModel.create({
        userId,
        accountId: createdId,
        categoryId: catId,
        subCategoryId: null,
        amount: Math.abs(initialDelta),
        currency: sheetAcc.currency,
        date: syncedAt,
        merchant,
        normalizedMerchant: normalizeMerchantKey(merchant),
        notes: 'Auto-added when importing new account from Google Sheets to match current balance.',
        tags: adjustmentTags,
        paymentMethod: 'other',
        attachments: [],
        isRecurring: false,
        isSplit: false,
        groupExpenseId: null,
      });
      expenseAddedCount += 1;
      totalAdjustedExpenseMinor += Math.abs(initialDelta);
    }

    resultItems.push({
      accountId: createdId,
      accountName: sheetAcc.name,
      currency: sheetAcc.currency,
      previousBalance: 0,
      ledgerBalance: fromMinor(openingMinor, sheetAcc.currency),
      sheetBalance: fromMinor(sheetAcc.currentBalanceMinor, sheetAcc.currency),
      finalBalance: fromMinor(sheetAcc.currentBalanceMinor, sheetAcc.currency),
      delta: fromMinor(initialDelta, sheetAcc.currency),
      source: 'created_from_sheet',
      action: 'create_account',
    });
  }

  const adjustmentsAdded = incomeAddedCount + expenseAddedCount;
  if (adjustmentsAdded > 0 || accountsCreated > 0) {
    const monthKey = `${syncedAt.getUTCFullYear()}-${String(syncedAt.getUTCMonth() + 1).padStart(2, '0')}`;
    await cacheDelete(
      CACHE_KEYS.DASHBOARD_SUMMARY(userId),
      CACHE_KEYS.ACCOUNT_BALANCES(userId),
      CACHE_KEYS.INCOME_SUMMARY(userId, monthKey),
      CACHE_KEYS.EXPENSE_SUMMARY(userId, monthKey),
      CACHE_KEYS.BUDGETS_OVERVIEW(userId, monthKey),
      CACHE_KEYS.CATEGORY_TREE(userId, monthKey),
    );

    await auditService
      .record({
        userId,
        entity: 'import_export',
        entityId: `google-sheets-reconcile:${syncedAt.toISOString()}`,
        entityLabel: 'Google Sheets balance reconciliation',
        action: 'update',
        after: {
          accountsChecked: plan.items.length,
          matchedCount: plan.matchedCount,
          mismatchCount: plan.mismatchCount,
          adjustmentsAdded,
          accountsCreated,
          incomeAddedCount,
          expenseAddedCount,
        },
      })
      .catch(() => undefined);
  }

  return {
    checked: true,
    accountsChecked: plan.items.length + accountsCreated,
    matchedCount: plan.matchedCount,
    mismatchCount: plan.mismatchCount,
    adjustmentsAdded,
    accountsCreated,
    incomeAddedCount,
    expenseAddedCount,
    totalAdjustedIncome: fromMinor(totalAdjustedIncomeMinor, workspaceCurrency),
    totalAdjustedExpense: fromMinor(totalAdjustedExpenseMinor, workspaceCurrency),
    items: resultItems,
  };
}

class GoogleSheetsService {
  /**
   * Returns current Google Sheets connection status, spreadsheet link, and sync preferences.
   */
  async getStatus(userId: string): Promise<GoogleConnectionStatusDTO> {
    await connectToDatabase();
    const doc = await googleConnectionRepository.findActiveByUserId(userId);
    return toStatusDto(doc);
  }

  /**
   * Initiates the Web Server OAuth 2.0 flow with least-privilege Sheets & Drive file scopes
   * and offline access for refresh token issuance.
   */
  initiateOAuthConnect(userId: string): {
    authorizeUrl: string;
    nonce: string;
    redirectUri: string;
    scopes: string[];
  } {
    const { state, nonce } = createGoogleSheetsOAuthState(userId);
    const authorizeUrl = buildGoogleSheetsAuthorizeUrl(state);
    return {
      authorizeUrl,
      nonce,
      redirectUri: getGoogleSheetsRedirectUri(),
      scopes: [...GOOGLE_SHEETS_SCOPES],
    };
  }

  /**
   * Completes the Google OAuth 2.0 callback, verifies the single-use CSRF state + cookie nonce,
   * encrypts the refresh token with AES-256-GCM, and saves the GoogleConnection record.
   */
  async completeOAuthCallback(params: {
    code: string;
    state: string | undefined;
    cookieNonce: string | undefined;
    sessionUserId?: string;
    fallbackEmail?: string;
  }): Promise<{ email: string | null }> {
    const boundUserId = consumeGoogleSheetsOAuthState(params.state, params.cookieNonce);
    if (!boundUserId) {
      throw new UnauthorizedError('OAuth state verification failed or expired. Please try again.');
    }

    if (params.sessionUserId && params.sessionUserId !== boundUserId) {
      throw new UnauthorizedError('OAuth callback user mismatch. Please reconnect.');
    }

    await connectToDatabase();
    const existing = await googleConnectionRepository.findActiveByUserId(boundUserId);
    const exchanged = await exchangeGoogleSheetsCode(params.code);

    let encryptedRefreshToken = existing?.encryptedRefreshToken ?? null;
    if (exchanged.refreshToken) {
      encryptedRefreshToken = encryptSecret(exchanged.refreshToken);
    }

    if (!encryptedRefreshToken) {
      throw new ExternalServiceError(
        'Google Sheets OAuth',
        'Google did not issue an offline refresh token. Please remove prior access in your Google Account security settings and reconnect.',
      );
    }

    const email = exchanged.email ?? existing?.email ?? params.fallbackEmail ?? null;

    await googleConnectionRepository.upsertByUserId(boundUserId, {
      email,
      encryptedRefreshToken,
      authMode: 'oauth_offline',
      status: 'connected',
      lastError: null,
    });

    logger.info('Google Sheets OAuth connection established', {
      userId: boundUserId,
      authMode: 'oauth_offline',
    });

    return { email };
  }

  /**
   * Registers a live AI Studio Workspace popup connection so connection status, email,
   * selected modules, and spreadsheet link persist in MongoDB while the short-lived
   * access token stays exclusively in browser memory.
   */
  async registerWorkspacePopupConnection(
    userId: string,
    email: string,
  ): Promise<GoogleConnectionStatusDTO> {
    await connectToDatabase();
    const existing = await googleConnectionRepository.findActiveByUserId(userId);
    const updated = await googleConnectionRepository.upsertByUserId(userId, {
      email: email.toLowerCase(),
      authMode: existing?.encryptedRefreshToken ? 'oauth_offline' : 'workspace_popup',
      status: 'connected',
      lastError: null,
    });
    return toStatusDto(updated);
  }

  /**
   * Updates user preferences for which modules to sync and whether automatic daily cron sync is enabled.
   */
  async updatePreferences(
    userId: string,
    input: UpdateGoogleSettingsInput,
  ): Promise<GoogleConnectionStatusDTO> {
    await connectToDatabase();
    const existing = await googleConnectionRepository.findActiveByUserId(userId);

    if (input.autoDailySync && !existing?.encryptedRefreshToken) {
      throw new ValidationError(
        'Automatic daily sync requires a saved offline Google OAuth connection (configured via GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).',
      );
    }

    const patch: Partial<GoogleConnectionDocument> = {};
    if (input.selectedModules) {
      patch.selectedModules = input.selectedModules;
    }
    if (input.autoDailySync !== undefined) {
      patch.autoDailySync = input.autoDailySync;
    }
    if (input.monthlySyncTarget !== undefined) {
      patch.monthlySyncTarget = Math.min(31, Math.max(1, Math.trunc(input.monthlySyncTarget)));
    }

    const updated = await googleConnectionRepository.upsertByUserId(userId, patch);
    return toStatusDto(updated);
  }

  /**
   * Syncs the user's selected financial modules into their single 'FinFlow Data' Google Sheet.
   * Uses the decrypted AES-256-GCM refresh token if stored, or a verified short-lived
   * Workspace access token passed via header in live preview mode.
   */
  async syncNow(
    userId: string,
    options: {
      modules?: readonly GoogleSheetsSyncModule[];
      workspaceCurrency?: string;
      googleAccessToken?: string | null;
      userEmail?: string;
      reconcileBalances?: boolean;
      confirmedAccountBalances?: readonly ConfirmedAccountBalanceInput[];
      trigger: GoogleSyncTrigger;
    },
  ): Promise<GoogleSyncResultDTO> {
    await connectToDatabase();
    const startedAt = Date.now();
    let connection = await googleConnectionRepository.findActiveByUserId(userId);

    if (!connection && options.googleAccessToken) {
      connection = await googleConnectionRepository.upsertByUserId(userId, {
        email: options.userEmail ?? null,
        authMode: 'workspace_popup',
        status: 'connected',
        lastError: null,
      });
    }

    if (!connection || connection.status === 'disconnected') {
      throw new ValidationError('Connect your Google account before syncing to Google Sheets.');
    }

    let decryptedRefreshToken: string | null = null;
    if (connection.encryptedRefreshToken) {
      try {
        decryptedRefreshToken = decryptSecret(connection.encryptedRefreshToken);
      } catch (err) {
        logger.error('Failed to decrypt stored Google refresh token', { userId, error: err });
        await googleConnectionRepository.upsertByUserId(userId, {
          status: 'token_expired',
          encryptedRefreshToken: null,
          autoDailySync: false,
          lastError: 'Stored Google token could not be decrypted. Please reconnect Google Sheets.',
        });
        throw new AppError(
          'Your Google Sheets connection needs to be reauthorized. Please reconnect.',
          ERROR_CODES.UNAUTHORIZED,
          HTTP_STATUS.UNAUTHORIZED,
        );
      }
    }

    const accessToken = options.googleAccessToken?.trim() || null;
    if (!decryptedRefreshToken && !accessToken) {
      throw new AppError(
        'Your Google session has expired. Please reconnect Google Sheets to sync.',
        ERROR_CODES.UNAUTHORIZED,
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    const targetModules =
      options.modules && options.modules.length > 0
        ? options.modules
        : connection.selectedModules.length > 0
          ? connection.selectedModules
          : [...GOOGLE_SHEETS_SYNC_MODULES];

    const currencyCode = options.workspaceCurrency || DEFAULT_CURRENCY;

    await googleConnectionRepository.upsertByUserId(userId, {
      status: 'syncing',
      selectedModules: [...targetModules],
      lastError: null,
    });

    try {
      const authClient = createSheetsAuthClient({
        refreshToken: decryptedRefreshToken,
        accessToken: decryptedRefreshToken ? null : accessToken,
      });

      const syncedAt = new Date();
      const hasUserConfirmedBalances = (options.confirmedAccountBalances?.length ?? 0) > 0;
      const shouldReconcile = options.reconcileBalances !== false || hasUserConfirmedBalances;

      // 1. Read existing Google Sheet balances BEFORE clearing tabs, confirm against both
      //    user-entered actual bank balances (if provided) and FinFlow ledger, and auto-add
      //    reconciling Income/Expense entries (or new accounts) if they do not match.
      let balanceCheck: GoogleBalanceCheckSummaryDTO | undefined;
      if (shouldReconcile) {
        const sheetBalances = await readSheetAccountBalances({
          authClient,
          spreadsheetId: connection.spreadsheetId,
          fallbackCurrency: currencyCode as CurrencyCode,
        });
        balanceCheck = await confirmAndReconcileAccountBalances(
          userId,
          sheetBalances,
          currencyCode as CurrencyCode,
          syncedAt,
          options.confirmedAccountBalances,
        );
      }

      // 2. Build fresh datasets (now including any auto-added adjustment entries & updated balances)
      const datasets = await buildModuleDatasets(userId, targetModules, currencyCode);
      const result = await syncDatasetsToGoogleSheets({
        authClient,
        existingSpreadsheetId: connection.spreadsheetId,
        currencyCode,
        datasets,
        syncedAtIso: syncedAt.toISOString(),
      });

      const durationMs = Date.now() - startedAt;
      const { monthKey } = getCurrentMonthMeta(syncedAt);
      const nextMonthlyCount =
        connection.monthlySyncMonthKey === monthKey ? (connection.monthlySyncCount ?? 0) + 1 : 1;

      await googleConnectionRepository.upsertByUserId(userId, {
        status: 'connected',
        spreadsheetId: result.spreadsheetId,
        spreadsheetUrl: result.spreadsheetUrl,
        lastSyncedAt: syncedAt,
        monthlySyncMonthKey: monthKey,
        monthlySyncCount: nextMonthlyCount,
        lastError: null,
        lastSyncSummary: {
          rowsWritten: result.rowsWritten,
          tabsSynced: result.tabsSynced,
          durationMs,
          triggeredBy: options.trigger,
        },
      });

      logger.info('Google Sheets sync completed', {
        userId,
        trigger: options.trigger,
        rowsWritten: result.rowsWritten,
        chunksWritten: result.chunksWritten,
        balanceAdjustmentsAdded: balanceCheck?.adjustmentsAdded ?? 0,
        accountsCreatedFromSheet: balanceCheck?.accountsCreated ?? 0,
        durationMs,
      });

      return {
        ...result,
        durationMs,
        syncedAt: syncedAt.toISOString(),
        balanceCheck,
      };
    } catch (error) {
      if (isGoogleTokenRevokedError(error)) {
        const reconnectMessage =
          'Your Google Sheets authorization expired or was revoked. Please reconnect Google Sheets.';
        await googleConnectionRepository.upsertByUserId(userId, {
          status: 'token_expired',
          encryptedRefreshToken: decryptedRefreshToken ? null : connection.encryptedRefreshToken,
          autoDailySync: false,
          lastError: reconnectMessage,
        });
        throw new AppError(reconnectMessage, ERROR_CODES.UNAUTHORIZED, HTTP_STATUS.UNAUTHORIZED);
      }

      const safeMessage =
        error instanceof Error
          ? error.message.slice(0, 300)
          : 'Google Sheets sync failed due to an upstream API error.';

      await googleConnectionRepository.upsertByUserId(userId, {
        status: 'error',
        lastError: safeMessage,
      });

      if (error instanceof AppError) {
        throw error;
      }
      throw new ExternalServiceError('Google Sheets', safeMessage);
    }
  }

  /**
   * Revokes any stored Google refresh token and disconnects FinFlow from Google Sheets.
   * The user's existing 'FinFlow Data' spreadsheet remains untouched in their Google Drive.
   */
  async disconnect(userId: string): Promise<GoogleConnectionStatusDTO> {
    await connectToDatabase();
    const existing = await googleConnectionRepository.findActiveByUserId(userId);

    if (existing?.encryptedRefreshToken) {
      try {
        const refreshToken = decryptSecret(existing.encryptedRefreshToken);
        await revokeGoogleRefreshToken(refreshToken);
      } catch {
        // Proceed with local disconnect even if token decryption or remote revocation fails
      }
    }

    const updated = await googleConnectionRepository.upsertByUserId(userId, {
      status: 'disconnected',
      email: null,
      encryptedRefreshToken: null,
      spreadsheetId: null,
      spreadsheetUrl: null,
      autoDailySync: false,
      lastError: null,
    });

    logger.info('Google Sheets connection disconnected', { userId });
    return toStatusDto(updated);
  }

  /**
   * Daily Vercel Cron job syncing all connected accounts that opted into automatic daily sync
   * and have a valid encrypted offline refresh token.
   */
  async runDailyCronSync(): Promise<{
    evaluated: number;
    synced: number;
    tokenExpired: number;
    failed: number;
  }> {
    await connectToDatabase();
    const eligible = await googleConnectionRepository.findConnectionsEligibleForDailySync();
    let synced = 0;
    let tokenExpired = 0;
    let failed = 0;

    for (const connection of eligible) {
      try {
        const userDoc = await UserModel.findById(connection.userId)
          .select('currency email')
          .lean()
          .exec();
        await this.syncNow(connection.userId, {
          modules: connection.selectedModules,
          workspaceCurrency: userDoc?.currency ?? DEFAULT_CURRENCY,
          userEmail: userDoc?.email,
          trigger: 'cron',
        });
        synced += 1;
      } catch (error) {
        if (error instanceof AppError && error.statusCode === HTTP_STATUS.UNAUTHORIZED) {
          tokenExpired += 1;
        } else {
          failed += 1;
        }
        logger.warn('Daily Google Sheets cron sync failed for user', {
          userId: connection.userId,
          error,
        });
      }
    }

    return {
      evaluated: eligible.length,
      synced,
      tokenExpired,
      failed,
    };
  }
}

export const googleSheetsService = new GoogleSheetsService();

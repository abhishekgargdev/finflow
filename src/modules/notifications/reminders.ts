import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { connectToDatabase } from '@/lib/mongoose';
import { AccountModel } from '@/modules/accounts/model';
import { CategoryModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { GoogleConnectionModel } from '@/modules/google-sheets/model';
import { NotificationService } from './service';

export interface LowBalanceReminderItem {
  accountId: string;
  accountName: string;
  currency: CurrencyCode;
  currentBalanceMinor: number;
  minimumBalanceMinor: number;
  shortfallMinor: number;
  severity: 'warning' | 'critical';
}

export interface BudgetCrossReminderItem {
  budgetId: string;
  label: string;
  currency: CurrencyCode;
  spentMinor: number;
  limitMinor: number;
  percentUsed: number;
  alertThreshold: number;
  status: 'warning' | 'exceeded';
  overBudgetMinor: number;
}

export interface GoogleSyncMonthlyReminder {
  connected: boolean;
  monthKey: string;
  daysLeftInMonth: number;
  monthlySyncTarget: number;
  monthlySyncCount: number;
  monthlySyncRemaining: number;
  lastSyncedAt: string | null;
  needsReminder: boolean;
  severity: 'info' | 'warning';
  message: string;
}

export interface RemindersSnapshotDTO {
  evaluatedAt: string;
  monthKey: string;
  lowBalanceAccounts: LowBalanceReminderItem[];
  budgetAlerts: BudgetCrossReminderItem[];
  googleSyncMonthly: GoogleSyncMonthlyReminder;
  totalActiveReminders: number;
}

export interface ReminderEvaluationResultDTO {
  snapshot: RemindersSnapshotDTO;
  dispatchedCount: number;
}

/**
 * Pure helper: evaluates accounts whose current balance has dropped below their
 * configured `minimumBalance` threshold.
 */
export function evaluateLowBalanceReminders(
  accounts: ReadonlyArray<{
    id: string;
    name: string;
    type: string;
    currency: CurrencyCode;
    currentBalance: number;
    minimumBalance: number | null;
    isArchived?: boolean;
  }>,
): LowBalanceReminderItem[] {
  const reminders: LowBalanceReminderItem[] = [];

  for (const acc of accounts) {
    if (acc.isArchived || acc.type === 'credit_card') continue;
    if (typeof acc.minimumBalance !== 'number' || acc.minimumBalance <= 0) continue;
    const currentMinor = Math.trunc(acc.currentBalance);
    const minMinor = Math.trunc(acc.minimumBalance);
    if (currentMinor < minMinor) {
      const shortfallMinor = minMinor - currentMinor;
      const severity: 'warning' | 'critical' =
        currentMinor <= 0 || currentMinor < Math.floor(minMinor * 0.5) ? 'critical' : 'warning';
      reminders.push({
        accountId: acc.id,
        accountName: acc.name,
        currency: acc.currency,
        currentBalanceMinor: currentMinor,
        minimumBalanceMinor: minMinor,
        shortfallMinor,
        severity,
      });
    }
  }

  return reminders;
}

/**
 * Pure helper: evaluates monthly budgets that have reached their warning threshold
 * or crossed 100% (exceeded).
 */
export function evaluateBudgetCrossReminders(params: {
  budgets: ReadonlyArray<{
    id: string;
    label: string;
    limitMinor: number;
    alertThreshold: number;
    spentMinor: number;
  }>;
  currency: CurrencyCode;
}): BudgetCrossReminderItem[] {
  const alerts: BudgetCrossReminderItem[] = [];

  for (const bud of params.budgets) {
    if (bud.limitMinor <= 0) continue;
    const spentMinor = Math.max(0, Math.trunc(bud.spentMinor));
    const limitMinor = Math.trunc(bud.limitMinor);
    const percentUsed = Number(((spentMinor / limitMinor) * 100).toFixed(1));
    const threshold = Math.min(99, Math.max(50, Math.trunc(bud.alertThreshold || 80)));

    if (spentMinor >= limitMinor) {
      alerts.push({
        budgetId: bud.id,
        label: bud.label,
        currency: params.currency,
        spentMinor,
        limitMinor,
        percentUsed,
        alertThreshold: threshold,
        status: 'exceeded',
        overBudgetMinor: spentMinor - limitMinor,
      });
    } else if (percentUsed >= threshold) {
      alerts.push({
        budgetId: bud.id,
        label: bud.label,
        currency: params.currency,
        spentMinor,
        limitMinor,
        percentUsed,
        alertThreshold: threshold,
        status: 'warning',
        overBudgetMinor: 0,
      });
    }
  }

  return alerts;
}

/**
 * Pure helper: calculates how many Google Sheets syncs remain for the current month
 * and how many days are left in the month.
 */
export function evaluateGoogleSheetsMonthlyReminder(params: {
  connected: boolean;
  monthlySyncTarget?: number | null;
  monthlySyncCount?: number | null;
  monthlySyncMonthKey?: string | null;
  lastSyncedAt?: Date | string | null;
  now?: Date;
}): GoogleSyncMonthlyReminder {
  const now = params.now ?? new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const daysLeftInMonth = Math.max(0, lastDay - now.getUTCDate());

  const target =
    typeof params.monthlySyncTarget === 'number' && params.monthlySyncTarget >= 1
      ? Math.trunc(params.monthlySyncTarget)
      : 1;
  const count =
    params.monthlySyncMonthKey === monthKey && typeof params.monthlySyncCount === 'number'
      ? Math.max(0, Math.trunc(params.monthlySyncCount))
      : 0;
  const remaining = Math.max(0, target - count);
  const lastSyncedIso = params.lastSyncedAt ? new Date(params.lastSyncedAt).toISOString() : null;

  const needsReminder = remaining > 0;
  const severity: 'info' | 'warning' = daysLeftInMonth <= 5 && needsReminder ? 'warning' : 'info';

  let message: string;
  if (!params.connected) {
    message = `Google Sheets is not connected yet. Connect and sync (${remaining} sync${remaining === 1 ? '' : 's'} left this month, ${daysLeftInMonth} day${daysLeftInMonth === 1 ? '' : 's'} remaining).`;
  } else if (remaining > 0) {
    message = `${remaining} of ${target} monthly Google Sheet sync${remaining === 1 ? '' : 's'} left for ${monthKey} (${daysLeftInMonth} day${daysLeftInMonth === 1 ? '' : 's'} remaining).`;
  } else {
    message = `All ${target} Google Sheet sync${target === 1 ? '' : 's'} completed for ${monthKey}.`;
  }

  return {
    connected: params.connected,
    monthKey,
    daysLeftInMonth,
    monthlySyncTarget: target,
    monthlySyncCount: count,
    monthlySyncRemaining: remaining,
    lastSyncedAt: lastSyncedIso,
    needsReminder,
    severity,
    message,
  };
}

/**
 * Computes a live snapshot of all 3 smart reminders for the authenticated user and
 * optionally dispatches deduplicated in-app/email/push notifications via `NotificationService`.
 */
export async function evaluateUserReminders(
  userId: string,
  options: { currency?: CurrencyCode; dispatch?: boolean; now?: Date } = {},
): Promise<ReminderEvaluationResultDTO> {
  await connectToDatabase();
  const now = options.now ?? new Date();
  const currency = options.currency ?? DEFAULT_CURRENCY;
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
  const dayKey = now.toISOString().slice(0, 10);

  const [accounts, categories, budgets, monthlyExpensesAgg, googleConn] = await Promise.all([
    AccountModel.find({ userId, deletedAt: null, isArchived: false }).lean().exec(),
    CategoryModel.find({ userId, deletedAt: null }).select('_id name').lean().exec(),
    BudgetModel.find({ userId, deletedAt: null, period: 'monthly' }).lean().exec(),
    ExpenseModel.aggregate<{ _id: string; total: number }>([
      { $match: { userId, deletedAt: null, date: { $gte: monthStart, $lte: monthEnd } } },
      { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
    ]).exec(),
    GoogleConnectionModel.findOne({ userId, deletedAt: null }).lean().exec(),
  ]);

  const catNameById = new Map(categories.map((c) => [String(c._id), c.name]));
  const spendByCat = new Map<string, number>();
  let overallSpendMinor = 0;
  for (const row of monthlyExpensesAgg) {
    const val = Math.trunc(row.total ?? 0);
    spendByCat.set(String(row._id), val);
    overallSpendMinor += val;
  }

  const lowBalanceAccounts = evaluateLowBalanceReminders(
    accounts.map((a) => ({
      id: String(a._id),
      name: a.name,
      type: a.type,
      currency: a.currency,
      currentBalance: a.currentBalance,
      minimumBalance: typeof a.minimumBalance === 'number' ? a.minimumBalance : null,
      isArchived: a.isArchived,
    })),
  );

  const budgetAlerts = evaluateBudgetCrossReminders({
    budgets: budgets.map((b) => ({
      id: String(b._id),
      label: b.categoryId
        ? (catNameById.get(b.categoryId) ?? 'Category Budget')
        : 'Overall Monthly Budget',
      limitMinor: b.amount,
      alertThreshold: b.alertThreshold,
      spentMinor: b.categoryId ? (spendByCat.get(b.categoryId) ?? 0) : overallSpendMinor,
    })),
    currency,
  });

  const googleSyncMonthly = evaluateGoogleSheetsMonthlyReminder({
    connected: googleConn?.status === 'connected' || googleConn?.status === 'syncing',
    monthlySyncTarget: googleConn?.monthlySyncTarget ?? 1,
    monthlySyncCount: googleConn?.monthlySyncCount ?? 0,
    monthlySyncMonthKey: googleConn?.monthlySyncMonthKey ?? null,
    lastSyncedAt: googleConn?.lastSyncedAt ?? null,
    now,
  });

  const totalActiveReminders =
    lowBalanceAccounts.length + budgetAlerts.length + (googleSyncMonthly.needsReminder ? 1 : 0);

  let dispatchedCount = 0;
  if (options.dispatch) {
    // 1. Low Account Balance Notifications
    for (const item of lowBalanceAccounts) {
      const res = await NotificationService.notify(userId, {
        type: 'system',
        severity: item.severity,
        title: `Low balance: ${item.accountName}`,
        body: `Current balance (${formatMoney(item.currentBalanceMinor, { currency: item.currency })}) is below your minimum limit of ${formatMoney(item.minimumBalanceMinor, { currency: item.currency })} (short by ${formatMoney(item.shortfallMinor, { currency: item.currency })}).`,
        link: `${ROUTES.ACCOUNTS}/${item.accountId}`,
        dedupeKey: `low-balance:${item.accountId}:${dayKey}`,
        metadata: {
          reminderKind: 'low_balance',
          accountId: item.accountId,
          shortfallMinor: item.shortfallMinor,
        },
      }).catch(() => null);
      if (res?.notification && !res.deduplicated) dispatchedCount += 1;
    }

    // 2. Budget Crossed / Approaching Notifications
    for (const alert of budgetAlerts) {
      const isExceeded = alert.status === 'exceeded';
      const res = await NotificationService.notify(userId, {
        type: 'budget_alert',
        severity: isExceeded ? 'critical' : 'warning',
        title: isExceeded
          ? `Budget crossed: ${alert.label}`
          : `Budget alert (${alert.percentUsed}%): ${alert.label}`,
        body: isExceeded
          ? `Spending reached ${formatMoney(alert.spentMinor, { currency: alert.currency })}, exceeding your ${formatMoney(alert.limitMinor, { currency: alert.currency })} monthly limit by ${formatMoney(alert.overBudgetMinor, { currency: alert.currency })}.`
          : `Spending is ${formatMoney(alert.spentMinor, { currency: alert.currency })} of ${formatMoney(alert.limitMinor, { currency: alert.currency })} (${alert.percentUsed}% of your monthly limit).`,
        link: ROUTES.BUDGETS,
        dedupeKey: `budget-alert:${alert.budgetId}:${monthKey}:${isExceeded ? 'exceeded' : 'threshold'}`,
        metadata: {
          reminderKind: 'budget_cross',
          budgetId: alert.budgetId,
          percentUsed: alert.percentUsed,
        },
      }).catch(() => null);
      if (res?.notification && !res.deduplicated) dispatchedCount += 1;
    }

    // 3. Google Sheets Monthly Sync Left Notification
    if (googleSyncMonthly.needsReminder) {
      const tier = googleSyncMonthly.daysLeftInMonth <= 5 ? 'urgent' : 'monthly';
      const res = await NotificationService.notify(userId, {
        type: 'import_done',
        severity: googleSyncMonthly.severity,
        title: `Google Sheets sync reminder (${googleSyncMonthly.monthlySyncRemaining} left)`,
        body: googleSyncMonthly.message,
        link: ROUTES.IMPORT_EXPORT,
        dedupeKey: `google-sync-left:${monthKey}:${tier}`,
        metadata: {
          reminderKind: 'google_sync_monthly',
          remaining: googleSyncMonthly.monthlySyncRemaining,
          daysLeftInMonth: googleSyncMonthly.daysLeftInMonth,
        },
      }).catch(() => null);
      if (res?.notification && !res.deduplicated) dispatchedCount += 1;
    }
  }

  return {
    snapshot: {
      evaluatedAt: now.toISOString(),
      monthKey,
      lowBalanceAccounts,
      budgetAlerts,
      googleSyncMonthly,
      totalActiveReminders,
    },
    dispatchedCount,
  };
}

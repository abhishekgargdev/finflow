import type { BudgetAlertLevel } from '@/constants/expenses';
import type { RecurrenceFrequency } from '@/constants/income';

/**
 * Normalizes a merchant name into a stable lowercase lookup key for Redis auto-suggest caching.
 */
export function normalizeMerchantKey(merchant: string): string {
  return merchant
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Computes net atomic balance delta(s) per accountId when an expense is created, updated,
 * soft-deleted, or restored.
 *
 * Expenses ALWAYS reduce `account.currentBalance` (making asset balances lower and
 * credit-card balances more negative, which directly increases credit card used limit).
 */
export function computeExpenseBalanceDeltas(
  previous: { accountId: string; amount: number } | null,
  next: { accountId: string; amount: number } | null,
): Map<string, number> {
  const deltas = new Map<string, number>();

  if (previous) {
    const prevAmount = Math.abs(Math.trunc(previous.amount));
    if (prevAmount > 0) {
      deltas.set(previous.accountId, (deltas.get(previous.accountId) ?? 0) + prevAmount);
    }
  }

  if (next) {
    const nextAmount = Math.abs(Math.trunc(next.amount));
    if (nextAmount > 0) {
      deltas.set(next.accountId, (deltas.get(next.accountId) ?? 0) - nextAmount);
    }
  }

  for (const [accountId, delta] of deltas.entries()) {
    if (delta === 0) {
      deltas.delete(accountId);
    }
  }

  return deltas;
}

export interface BudgetEvaluationInput {
  spentMinor: number;
  limitMinor: number;
  alertThreshold: number;
  monthKey: string;
  thresholdAlertSentMonth: string | null;
  exceededAlertSentMonth: string | null;
}

export interface BudgetEvaluationResult {
  spentMinor: number;
  remainingMinor: number;
  overBudgetMinor: number;
  percentUsed: number;
  status: BudgetAlertLevel;
  /** Non-null when a fresh threshold or 100% alert should fire for this month. */
  alertToFire: Exclude<BudgetAlertLevel, 'none'> | null;
}

/**
 * Evaluates monthly budget progress and determines whether a deduplicated threshold (e.g. 80%)
 * or exceeded (100%) notification should be dispatched for the active month.
 */
export function evaluateBudgetProgress(input: BudgetEvaluationInput): BudgetEvaluationResult {
  const spent = Math.max(0, Math.trunc(input.spentMinor));
  const limit = Math.max(1, Math.trunc(input.limitMinor));
  const threshold = Math.min(100, Math.max(1, Math.trunc(input.alertThreshold)));

  const rawPercent = (spent / limit) * 100;
  const percentUsed = Math.round(rawPercent * 10) / 10;
  const remainingMinor = Math.max(0, limit - spent);
  const overBudgetMinor = Math.max(0, spent - limit);

  let status: BudgetAlertLevel = 'none';
  if (spent >= limit) {
    status = 'exceeded';
  } else if (percentUsed >= threshold) {
    status = 'warning';
  }

  let alertToFire: Exclude<BudgetAlertLevel, 'none'> | null = null;
  if (status === 'exceeded' && input.exceededAlertSentMonth !== input.monthKey) {
    alertToFire = 'exceeded';
  } else if (status === 'warning' && input.thresholdAlertSentMonth !== input.monthKey) {
    alertToFire = 'warning';
  }

  return {
    spentMinor: spent,
    remainingMinor,
    overBudgetMinor,
    percentUsed,
    status,
    alertToFire,
  };
}

/**
 * Converts a recurring expense amount & cadence into an equivalent monthly integer minor-unit cost
 * so users can compare subscriptions with daily, weekly, monthly, or yearly billing cycles.
 */
export function normalizeToMonthlyMinor(
  amountMinor: number,
  frequency: RecurrenceFrequency,
  interval: number,
): number {
  const safeAmount = Math.max(0, Math.trunc(amountMinor));
  const safeInterval = Math.max(1, Math.trunc(interval));

  switch (frequency) {
    case 'daily':
      return Math.round((safeAmount * 30) / safeInterval);
    case 'weekly':
      return Math.round((safeAmount * 52) / (12 * safeInterval));
    case 'monthly':
      return Math.round(safeAmount / safeInterval);
    case 'yearly':
      return Math.round(safeAmount / (12 * safeInterval));
  }
}

export interface ExpenseSummaryWindows {
  monthKey: string;
  todayStartUtc: Date;
  todayEndUtc: Date;
  weekStartUtc: Date;
  weekEndUtc: Date;
  monthStartUtc: Date;
  monthEndUtc: Date;
  elapsedDaysInMonth: number;
}

/**
 * Resolves UTC boundaries for Today, This Week (Mon-Sun), and the requested YYYY-MM month
 * along with elapsed days used to calculate daily average spend accurately.
 */
export function resolveExpenseSummaryWindows(
  monthParam?: string,
  now: Date = new Date(),
): ExpenseSummaryWindows {
  const todayStartUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
  );
  const todayEndUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0),
  );

  // ISO week starting Monday 00:00 UTC
  const dayOfWeek = todayStartUtc.getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const weekStartUtc = new Date(todayStartUtc.getTime());
  weekStartUtc.setUTCDate(weekStartUtc.getUTCDate() - daysSinceMonday);
  const weekEndUtc = new Date(weekStartUtc.getTime());
  weekEndUtc.setUTCDate(weekEndUtc.getUTCDate() + 7);

  let year = now.getUTCFullYear();
  let monthIndex = now.getUTCMonth();

  if (monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
    const [y, m] = monthParam.split('-').map(Number);
    year = y;
    monthIndex = m - 1;
  }

  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthStartUtc = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const monthEndUtc = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));

  const daysInMonth = Math.round(
    (monthEndUtc.getTime() - monthStartUtc.getTime()) / (24 * 60 * 60 * 1000),
  );

  let elapsedDaysInMonth = daysInMonth;
  if (year === now.getUTCFullYear() && monthIndex === now.getUTCMonth()) {
    elapsedDaysInMonth = Math.max(1, now.getUTCDate());
  } else if (monthStartUtc.getTime() > now.getTime()) {
    elapsedDaysInMonth = 1;
  }

  return {
    monthKey,
    todayStartUtc,
    todayEndUtc,
    weekStartUtc,
    weekEndUtc,
    monthStartUtc,
    monthEndUtc,
    elapsedDaysInMonth,
  };
}

/**
 * Computes integer daily average spend for the selected month window.
 */
export function computeDailyAverageMinor(monthTotalMinor: number, elapsedDays: number): number {
  const total = Math.max(0, Math.trunc(monthTotalMinor));
  const days = Math.max(1, Math.trunc(elapsedDays));
  return Math.round(total / days);
}

/**
 * Builds percentage category shares sorted descending for the Expenses summary header.
 */
export function buildTopCategoryShares(
  buckets: ReadonlyArray<{
    categoryId: string;
    categoryName: string;
    totalMinor: number;
    count: number;
  }>,
  monthTotalMinor: number,
  limit = 5,
): Array<{
  categoryId: string;
  categoryName: string;
  totalMinor: number;
  count: number;
  sharePercent: number;
}> {
  const denom = Math.max(1, Math.trunc(monthTotalMinor));
  return [...buckets]
    .sort((a, b) => b.totalMinor - a.totalMinor)
    .slice(0, limit)
    .map((item) => ({
      ...item,
      totalMinor: Math.max(0, Math.trunc(item.totalMinor)),
      sharePercent:
        monthTotalMinor > 0 ? Math.round((item.totalMinor / denom) * 1000) / 10 : 0,
    }));
}

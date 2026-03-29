import {
  INCOME_LIMITS,
  type IncomeStatus,
  type RecurrenceFrequency,
} from '@/constants/income';
import { percentageDelta } from '@/lib/money';
import type { IncomeSparklinePoint, IncomeTopSource } from '@/modules/income/schema';

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Checks that an income date does not exceed 1 year ahead of the reference timestamp.
 */
export function isDateWithinOneYearAhead(date: Date, now: Date = new Date()): boolean {
  if (Number.isNaN(date.getTime())) return false;
  const maxUtc = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + INCOME_LIMITS.MAX_FUTURE_DAYS,
      23,
      59,
      59,
      999,
    ),
  );
  return date.getTime() <= maxUtc.getTime();
}

/**
 * Advances a UTC date by `interval` units of `frequency`, clamping end-of-month dates
 * cleanly (e.g. Jan 31 + 1 month -> Feb 28/29 instead of overflowing into March).
 */
export function computeNextRecurrenceDate(
  fromDate: Date,
  frequency: RecurrenceFrequency,
  interval: number,
): Date {
  const safeInterval = Math.max(1, Math.trunc(interval));
  const year = fromDate.getUTCFullYear();
  const month = fromDate.getUTCMonth();
  const day = fromDate.getUTCDate();
  const hours = fromDate.getUTCHours();
  const minutes = fromDate.getUTCMinutes();
  const seconds = fromDate.getUTCSeconds();

  if (frequency === 'daily') {
    return new Date(Date.UTC(year, month, day + safeInterval, hours, minutes, seconds, 0));
  }

  if (frequency === 'weekly') {
    return new Date(Date.UTC(year, month, day + safeInterval * 7, hours, minutes, seconds, 0));
  }

  if (frequency === 'monthly') {
    const targetMonthIndex = month + safeInterval;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(day, daysInTargetMonth);
    return new Date(
      Date.UTC(targetYear, normalizedMonth, clampedDay, hours, minutes, seconds, 0),
    );
  }

  // yearly
  const targetYear = year + safeInterval;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return new Date(Date.UTC(targetYear, month, clampedDay, hours, minutes, seconds, 0));
}

/**
 * Computes all due recurring occurrence timestamps up to `asOf` (capped for safety)
 * along with the next scheduled run timestamp after processing.
 */
export function collectDueOccurrences(
  rule: {
    frequency: RecurrenceFrequency;
    interval: number;
    startDate: Date;
    endDate: Date | null;
    nextRunAt: Date | null;
  },
  asOf: Date,
  maxOccurrences: number = INCOME_LIMITS.MAX_CRON_OCCURRENCES_PER_TEMPLATE,
): { occurrences: Date[]; nextRunAt: Date | null } {
  const occurrences: Date[] = [];
  let cursor = rule.nextRunAt ? new Date(rule.nextRunAt) : new Date(rule.startDate);

  if (Number.isNaN(cursor.getTime())) {
    return { occurrences: [], nextRunAt: null };
  }

  while (cursor.getTime() <= asOf.getTime() && occurrences.length < maxOccurrences) {
    if (rule.endDate && cursor.getTime() > rule.endDate.getTime()) {
      return { occurrences, nextRunAt: null };
    }

    occurrences.push(new Date(cursor));
    cursor = computeNextRecurrenceDate(cursor, rule.frequency, rule.interval);
  }

  if (rule.endDate && cursor.getTime() > rule.endDate.getTime()) {
    return { occurrences, nextRunAt: null };
  }

  return { occurrences, nextRunAt: cursor };
}

/**
 * Deterministic idempotency key per recurring template and UTC calendar day.
 */
export function buildRecurrenceOccurrenceKey(parentId: string, occurrenceDate: Date): string {
  const isoDay = occurrenceDate.toISOString().slice(0, 10);
  return `${parentId}:${isoDay}`;
}

export interface IncomeBalanceSnapshot {
  accountId: string;
  amount: number;
  status: IncomeStatus;
  deleted: boolean;
}

/**
 * Computes exact per-account integer minor-unit balance deltas when an income record
 * is created, edited, soft-deleted, or restored. Only `received` non-deleted records
 * affect account balances.
 */
export function computeIncomeBalanceDeltas(
  previous: IncomeBalanceSnapshot | null,
  next: IncomeBalanceSnapshot | null,
): Map<string, number> {
  const deltas = new Map<string, number>();

  const apply = (accountId: string, delta: number) => {
    const truncated = Math.trunc(delta);
    if (truncated === 0) return;
    const updated = (deltas.get(accountId) ?? 0) + truncated;
    if (updated === 0) {
      deltas.delete(accountId);
    } else {
      deltas.set(accountId, updated);
    }
  };

  if (previous && !previous.deleted && previous.status === 'received') {
    apply(previous.accountId, -Math.abs(previous.amount));
  }

  if (next && !next.deleted && next.status === 'received') {
    apply(next.accountId, Math.abs(next.amount));
  }

  return deltas;
}

/**
 * Resolves a UTC month window (`YYYY-MM`) alongside the previous month and 6-month sparkline range.
 */
export function resolveIncomeMonthWindows(monthKey?: string, now: Date = new Date()): {
  monthKey: string;
  thisMonthStart: Date;
  thisMonthEnd: Date;
  lastMonthStart: Date;
  lastMonthEnd: Date;
  sparklineStart: Date;
  sparklineMonths: Array<{ monthKey: string; label: string }>;
} {
  let year = now.getUTCFullYear();
  let monthIndex = now.getUTCMonth();

  if (monthKey && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    const [y, m] = monthKey.split('-').map(Number);
    year = y;
    monthIndex = m - 1;
  }

  const resolvedKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const thisMonthStart = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const thisMonthEnd = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));
  const lastMonthStart = new Date(Date.UTC(year, monthIndex - 1, 1, 0, 0, 0, 0));
  const lastMonthEnd = thisMonthStart;
  const sparklineStart = new Date(Date.UTC(year, monthIndex - 5, 1, 0, 0, 0, 0));

  const sparklineMonths: Array<{ monthKey: string; label: string }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(year, monthIndex - offset, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    sparklineMonths.push({ monthKey: key, label: MONTH_SHORT_LABELS[d.getUTCMonth()] });
  }

  return {
    monthKey: resolvedKey,
    thisMonthStart,
    thisMonthEnd,
    lastMonthStart,
    lastMonthEnd,
    sparklineStart,
    sparklineMonths,
  };
}

/**
 * Builds the 6-month sparkline series and computes month-over-month percentage change.
 */
export function buildIncomeSummaryMetrics(params: {
  thisMonthMinor: number;
  lastMonthMinor: number;
  thisMonthCount: number;
  recurringActiveCount: number;
  topSource: IncomeTopSource | null;
  monthlyTotals: ReadonlyMap<string, { totalMinor: number; count: number }>;
  sparklineMonths: ReadonlyArray<{ monthKey: string; label: string }>;
}): {
  thisMonthMinor: number;
  lastMonthMinor: number;
  changePercent: number;
  thisMonthCount: number;
  recurringActiveCount: number;
  topSource: IncomeTopSource | null;
  sparkline: IncomeSparklinePoint[];
} {
  const thisMonth = Math.trunc(params.thisMonthMinor);
  const lastMonth = Math.trunc(params.lastMonthMinor);

  const sparkline: IncomeSparklinePoint[] = params.sparklineMonths.map((item) => {
    const bucket = params.monthlyTotals.get(item.monthKey);
    return {
      monthKey: item.monthKey,
      label: item.label,
      totalMinor: Math.trunc(bucket?.totalMinor ?? 0),
      count: Math.trunc(bucket?.count ?? 0),
    };
  });

  return {
    thisMonthMinor: thisMonth,
    lastMonthMinor: lastMonth,
    changePercent: percentageDelta(thisMonth, lastMonth),
    thisMonthCount: Math.trunc(params.thisMonthCount),
    recurringActiveCount: Math.trunc(params.recurringActiveCount),
    topSource: params.topSource,
    sparkline,
  };
}

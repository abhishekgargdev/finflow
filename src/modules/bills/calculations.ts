import type { BillFrequency, BillPaymentStatus } from '@/constants/bills';
import type { CurrencyCode } from '@/constants/currencies';
import type { DetectedSubscriptionSuggestionDTO, UnusedSubscriptionHintDTO } from './schema';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Formats a Date into canonical UTC YYYY-MM-DD key.
 */
export function toUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Normalizes a Date or ISO date string to UTC midnight (00:00:00.000Z).
 */
export function toUtcDayStart(input: Date | string): Date {
  const parsed = input instanceof Date ? input : new Date(input);
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/**
 * Returns number of days in a UTC month (0-indexed month: 0 = Jan, 11 = Dec).
 */
export function daysInUtcMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Creates a clamped UTC date for (year, monthIndex, dueDay), handling Feb 28/29 & 30-day months.
 */
export function clampUtcMonthDay(year: number, monthIndex: number, day: number): Date {
  const maxDay = daysInUtcMonth(year, monthIndex);
  const clampedDay = Math.max(1, Math.min(day, maxDay));
  return new Date(Date.UTC(year, monthIndex, clampedDay));
}

/**
 * Whole integer calendar days between two UTC dates (target - reference).
 */
export function diffUtcDays(target: Date, reference: Date): number {
  const t = toUtcDayStart(target).getTime();
  const r = toUtcDayStart(reference).getTime();
  return Math.round((t - r) / MS_PER_DAY);
}

/**
 * Adds a number of whole UTC days.
 */
export function addUtcDays(date: Date, days: number): Date {
  return new Date(toUtcDayStart(date).getTime() + days * MS_PER_DAY);
}

/**
 * Converts a bill's integer minor amount and cadence into normalized monthly & yearly minor costs.
 * Uses integer rounding so all returned monetary values remain exact minor units.
 */
export function normalizeBillCadenceCost(
  amountMinor: number,
  frequency: BillFrequency,
  customIntervalDays?: number | null,
): { monthlyMinor: number; yearlyMinor: number } {
  const amount = Math.max(0, Math.trunc(amountMinor));

  switch (frequency) {
    case 'monthly':
      return {
        monthlyMinor: amount,
        yearlyMinor: amount * 12,
      };
    case 'quarterly':
      return {
        monthlyMinor: Math.round(amount / 3),
        yearlyMinor: amount * 4,
      };
    case 'yearly':
      return {
        monthlyMinor: Math.round(amount / 12),
        yearlyMinor: amount,
      };
    case 'custom': {
      const interval = Math.max(1, Math.trunc(customIntervalDays ?? 30));
      const yearlyMinor = Math.round((amount * 365) / interval);
      const monthlyMinor = Math.round(yearlyMinor / 12);
      return { monthlyMinor, yearlyMinor };
    }
  }
}

export interface BillScheduleInput {
  frequency: BillFrequency;
  customIntervalDays: number | null;
  dueDay: number | null;
  dueDate: Date | null;
  startDate: Date;
  endDate: Date | null;
  dueDateOverrides?: Array<{
    originalDueDateKey: string;
    rescheduledDate: Date;
  }>;
}

export interface BillOccurrence {
  /** Effective date after applying any one-off calendar reschedule override. */
  effectiveDate: Date;
  /** Original scheduled date key used to match BillPayment records. */
  originalDueDateKey: string;
  originalDate: Date;
  isRescheduled: boolean;
}

/**
 * Generates all scheduled due occurrences for a Bill overlapping [rangeStart, rangeEnd] (inclusive).
 * Applies any one-off dueDateOverrides so drag-to-reschedule shifts only that cycle.
 */
export function generateBillOccurrencesInRange(
  bill: BillScheduleInput,
  rangeStartInput: Date,
  rangeEndInput: Date,
): BillOccurrence[] {
  const rangeStart = toUtcDayStart(rangeStartInput);
  const rangeEnd = toUtcDayStart(rangeEndInput);
  if (rangeEnd < rangeStart) return [];

  const startBound = toUtcDayStart(bill.startDate);
  const endBound = bill.endDate ? toUtcDayStart(bill.endDate) : null;

  const overrideMap = new Map<string, Date>();
  for (const ov of bill.dueDateOverrides ?? []) {
    overrideMap.set(ov.originalDueDateKey, toUtcDayStart(ov.rescheduledDate));
  }

  // Expand raw scan window by 35 days on each side so rescheduled occurrences crossing month bounds are included
  const scanStart = addUtcDays(rangeStart, -35);
  const scanEnd = addUtcDays(rangeEnd, 35);

  const rawDates: Date[] = [];

  if (bill.frequency === 'monthly' || bill.frequency === 'quarterly' || bill.frequency === 'yearly') {
    const stepMonths = bill.frequency === 'monthly' ? 1 : bill.frequency === 'quarterly' ? 3 : 12;
    const anchor = bill.dueDate ? toUtcDayStart(bill.dueDate) : startBound;
    const anchorDay = bill.dueDay ?? anchor.getUTCDate();

    let year = anchor.getUTCFullYear();
    let month = anchor.getUTCMonth();

    // Fast-forward or rewind cursor to just before scanStart
    const targetMonthIndex = scanStart.getUTCFullYear() * 12 + scanStart.getUTCMonth();
    const anchorMonthIndex = year * 12 + month;
    if (anchorMonthIndex < targetMonthIndex) {
      const diff = targetMonthIndex - anchorMonthIndex;
      const steps = Math.floor(diff / stepMonths);
      const nextTotal = anchorMonthIndex + steps * stepMonths;
      year = Math.floor(nextTotal / 12);
      month = nextTotal % 12;
    }

    let guard = 0;
    while (guard < 600) {
      guard += 1;
      const candidate = clampUtcMonthDay(year, month, anchorDay);
      if (candidate > scanEnd) break;
      if (candidate >= startBound && (!endBound || candidate <= endBound)) {
        rawDates.push(candidate);
      }
      const nextTotal = year * 12 + month + stepMonths;
      year = Math.floor(nextTotal / 12);
      month = nextTotal % 12;
    }
  } else {
    // Custom interval in days
    const interval = Math.max(1, Math.trunc(bill.customIntervalDays ?? 30));
    const anchor = bill.dueDate ? toUtcDayStart(bill.dueDate) : startBound;
    let cursor = anchor;

    if (cursor < scanStart) {
      const daysBehind = diffUtcDays(scanStart, cursor);
      const jumps = Math.floor(daysBehind / interval);
      cursor = addUtcDays(cursor, jumps * interval);
    }

    let guard = 0;
    while (guard < 600 && cursor <= scanEnd) {
      guard += 1;
      if (cursor >= startBound && (!endBound || cursor <= endBound)) {
        rawDates.push(cursor);
      }
      cursor = addUtcDays(cursor, interval);
    }
  }

  const occurrences: BillOccurrence[] = [];
  for (const originalDate of rawDates) {
    const originalDueDateKey = toUtcDateKey(originalDate);
    const rescheduled = overrideMap.get(originalDueDateKey);
    const effectiveDate = rescheduled ?? originalDate;

    if (effectiveDate >= rangeStart && effectiveDate <= rangeEnd) {
      occurrences.push({
        effectiveDate,
        originalDueDateKey,
        originalDate,
        isRescheduled: Boolean(rescheduled && toUtcDateKey(rescheduled) !== originalDueDateKey),
      });
    }
  }

  return occurrences.sort((a, b) => a.effectiveDate.getTime() - b.effectiveDate.getTime());
}

/**
 * Resolves the active upcoming or overdue cycle for a Bill as of `now`,
 * considering existing BillPayment records (paid, skipped, snoozed).
 */
export function resolveNextBillCycle(
  bill: BillScheduleInput,
  payments: Array<{
    dueDateKey: string;
    status: BillPaymentStatus;
    snoozedUntil: Date | null;
  }>,
  now: Date = new Date(),
): {
  nextDueDate: Date | null;
  originalDueDateKey: string | null;
  daysUntilDue: number | null;
  status: BillPaymentStatus;
  snoozedUntil: Date | null;
} {
  const today = toUtcDayStart(now);
  const paymentByKey = new Map(payments.map((p) => [p.dueDateKey, p]));

  // Look 45 days back (for unpaid overdue cycles) and 400 days forward (for yearly bills)
  const occurrences = generateBillOccurrencesInRange(
    bill,
    addUtcDays(today, -45),
    addUtcDays(today, 400),
  );

  for (const occ of occurrences) {
    const rec = paymentByKey.get(occ.originalDueDateKey);
    if (rec?.status === 'paid' || rec?.status === 'skipped') {
      continue;
    }

    const effectiveDue =
      rec?.snoozedUntil && toUtcDayStart(rec.snoozedUntil) > occ.effectiveDate
        ? toUtcDayStart(rec.snoozedUntil)
        : occ.effectiveDate;
    const days = diffUtcDays(effectiveDue, today);
    const computedStatus: BillPaymentStatus = days < 0 ? 'overdue' : 'upcoming';

    return {
      nextDueDate: effectiveDue,
      originalDueDateKey: occ.originalDueDateKey,
      daysUntilDue: days,
      status: computedStatus,
      snoozedUntil: rec?.snoozedUntil ?? null,
    };
  }

  return {
    nextDueDate: null,
    originalDueDateKey: null,
    daysUntilDue: null,
    status: 'paid',
    snoozedUntil: null,
  };
}

/**
 * Evaluates whether a reminder notification should trigger today for a bill occurrence.
 * Returns the matched reminder offset (in days, or negative for overdue) or null.
 */
export function matchReminderTrigger(
  daysUntilDue: number,
  reminderDaysBefore: readonly number[],
): { trigger: 'reminder' | 'due_today' | 'overdue'; daysOffset: number } | null {
  if (daysUntilDue < 0) {
    // Overdue reminders fire on day 1 overdue, day 3 overdue, and every 7 days after
    const overdueDays = Math.abs(daysUntilDue);
    if (overdueDays === 1 || overdueDays === 3 || overdueDays % 7 === 0) {
      return { trigger: 'overdue', daysOffset: daysUntilDue };
    }
    return null;
  }

  if (daysUntilDue === 0) {
    return { trigger: 'due_today', daysOffset: 0 };
  }

  if (reminderDaysBefore.includes(daysUntilDue)) {
    return { trigger: 'reminder', daysOffset: daysUntilDue };
  }

  return null;
}

export interface ExpensePatternSample {
  merchant: string;
  normalizedMerchant: string;
  amount: number;
  currency: CurrencyCode;
  date: Date;
  accountId: string;
  categoryId: string;
}

/**
 * Pure heuristic subscription detector: scans repeated merchant expenses over the past 12 months
 * and identifies consistent monthly/quarterly/yearly charges that are not yet tracked as Bills.
 */
export function detectRecurringSubscriptionsFromExpenses(
  expenses: readonly ExpensePatternSample[],
  existingBillKeys: ReadonlySet<string>,
): DetectedSubscriptionSuggestionDTO[] {
  const byMerchant = new Map<string, ExpensePatternSample[]>();

  for (const exp of expenses) {
    const key = exp.normalizedMerchant.trim().toLowerCase();
    if (!key || existingBillKeys.has(key)) continue;
    const list = byMerchant.get(key) ?? [];
    list.push(exp);
    byMerchant.set(key, list);
  }

  const suggestions: DetectedSubscriptionSuggestionDTO[] = [];

  for (const [normalizedMerchant, list] of byMerchant.entries()) {
    if (list.length < 2) continue;

    // Sort ascending by date
    const sorted = [...list].sort((a, b) => a.date.getTime() - b.date.getTime());

    // Compute consecutive day gaps (ignore same-day duplicates)
    const gaps: number[] = [];
    for (let i = 1; i < sorted.length; i += 1) {
      const gap = diffUtcDays(sorted[i].date, sorted[i - 1].date);
      if (gap >= 15) {
        gaps.push(gap);
      }
    }
    if (gaps.length === 0) continue;

    const avgGap = gaps.reduce((sum, g) => sum + g, 0) / gaps.length;

    let detectedFrequency: 'monthly' | 'quarterly' | 'yearly' | null = null;
    if (avgGap >= 25 && avgGap <= 36) {
      detectedFrequency = 'monthly';
    } else if (avgGap >= 80 && avgGap <= 105) {
      detectedFrequency = 'quarterly';
    } else if (avgGap >= 345 && avgGap <= 385) {
      detectedFrequency = 'yearly';
    }

    if (!detectedFrequency) continue;

    // Check amount consistency (within 18% spread around median)
    const amounts = sorted.map((e) => e.amount).sort((a, b) => a - b);
    const medianAmount = amounts[Math.floor(amounts.length / 2)];
    if (medianAmount <= 0) continue;

    const consistentCount = amounts.filter(
      (amt) => Math.abs(amt - medianAmount) / medianAmount <= 0.18,
    ).length;
    const consistencyRatio = consistentCount / amounts.length;
    if (consistencyRatio < 0.65) continue;

    const latest = sorted[sorted.length - 1];
    const confidence: 'high' | 'medium' =
      sorted.length >= 3 && consistencyRatio >= 0.85 ? 'high' : 'medium';

    suggestions.push({
      merchant: latest.merchant,
      normalizedMerchant,
      estimatedAmountMinor: Math.trunc(latest.amount),
      currency: latest.currency,
      detectedFrequency,
      suggestedDueDay: latest.date.getUTCDate(),
      occurrencesCount: sorted.length,
      lastChargedAt: latest.date.toISOString(),
      accountId: latest.accountId || null,
      categoryId: latest.categoryId || null,
      confidence,
    });
  }

  return suggestions.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1;
    return b.estimatedAmountMinor - a.estimatedAmountMinor;
  });
}

export interface SubscriptionAuditInput {
  id: string;
  name: string;
  provider: string;
  type: string;
  amount: number;
  currency: CurrencyCode;
  frequency: BillFrequency;
  customIntervalDays: number | null;
  autoPay: boolean;
  priceHistoryCount: number;
  latestPriceDeltaPercent: number | null;
  categoryName: string | null;
  paidCountLast180Days: number;
  skippedCountLast180Days: number;
}

/**
 * Deterministic fallback audit for potentially unused, duplicate, or price-creeping subscriptions
 * so users always get grounded hints even when AI is disabled or rate-limited.
 */
export function buildDeterministicUnusedHints(
  subscriptions: readonly SubscriptionAuditInput[],
): UnusedSubscriptionHintDTO[] {
  const hints: UnusedSubscriptionHintDTO[] = [];

  // 1. Flag subscriptions with significant price hikes (>= 15%)
  for (const sub of subscriptions) {
    const { monthlyMinor, yearlyMinor } = normalizeBillCadenceCost(
      sub.amount,
      sub.frequency,
      sub.customIntervalDays,
    );

    if (sub.latestPriceDeltaPercent !== null && sub.latestPriceDeltaPercent >= 15) {
      hints.push({
        billId: sub.id,
        name: sub.name,
        provider: sub.provider,
        monthlyMinor,
        yearlyMinor,
        currency: sub.currency,
        reason: `Price increased by ${sub.latestPriceDeltaPercent.toFixed(1)}% since its previous billing rate.`,
        suggestedAction: 'Review whether a lower tier or annual plan offers better value.',
        source: 'deterministic',
      });
      continue;
    }

    if (sub.skippedCountLast180Days >= 2) {
      hints.push({
        billId: sub.id,
        name: sub.name,
        provider: sub.provider,
        monthlyMinor,
        yearlyMinor,
        currency: sub.currency,
        reason: `Skipped ${sub.skippedCountLast180Days} billing cycles in the last 6 months.`,
        suggestedAction: 'Consider pausing or cancelling if you are no longer using it regularly.',
        source: 'deterministic',
      });
      continue;
    }

    if (sub.autoPay && sub.paidCountLast180Days === 0) {
      hints.push({
        billId: sub.id,
        name: sub.name,
        provider: sub.provider,
        monthlyMinor,
        yearlyMinor,
        currency: sub.currency,
        reason: 'Auto-pay is enabled with no reviewed payments logged in the last 6 months.',
        suggestedAction: 'Confirm active usage before the next automatic renewal.',
        source: 'deterministic',
      });
    }
  }

  // 2. Flag multiple active subscriptions sharing the same category (overlap hint)
  const byCategory = new Map<string, SubscriptionAuditInput[]>();
  for (const sub of subscriptions) {
    if (!sub.categoryName) continue;
    const key = sub.categoryName.toLowerCase();
    const list = byCategory.get(key) ?? [];
    list.push(sub);
    byCategory.set(key, list);
  }

  const flaggedIds = new Set(hints.map((h) => h.billId));
  for (const [categoryKey, subs] of byCategory.entries()) {
    if (subs.length < 3) continue;
    const mostExpensive = [...subs].sort((a, b) => b.amount - a.amount)[0];
    if (!mostExpensive || flaggedIds.has(mostExpensive.id)) continue;
    const { monthlyMinor, yearlyMinor } = normalizeBillCadenceCost(
      mostExpensive.amount,
      mostExpensive.frequency,
      mostExpensive.customIntervalDays,
    );
    hints.push({
      billId: mostExpensive.id,
      name: mostExpensive.name,
      provider: mostExpensive.provider,
      monthlyMinor,
      yearlyMinor,
      currency: mostExpensive.currency,
      reason: `You have ${subs.length} active subscriptions in ${mostExpensive.categoryName ?? categoryKey}.`,
      suggestedAction: 'Check for overlapping features across these plans and consolidate if possible.',
      source: 'deterministic',
    });
  }

  return hints.slice(0, 6);
}

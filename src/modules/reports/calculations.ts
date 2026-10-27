import {
  summarizeLedgerTransactions,
  type LedgerEntryInput,
  type LedgerSummaryTotals,
} from '@/constants/ledger';
import {
  DEFAULT_DEDUCTIBLE_CATEGORY_KEYWORDS,
  REPORT_LIMITS,
  type ReportCompareMode,
  type ReportDatePreset,
  type ReportScheduleFrequency,
} from '@/constants/reports';
import { resolveDateRange } from '@/lib/date';
import { percentageDelta } from '@/lib/money';

export interface ResolvedDateWindow {
  from: Date;
  to: Date;
  label: string;
  preset: ReportDatePreset;
}

export interface DateChunk {
  from: Date;
  to: Date;
}

const MONTH_NAMES_SHORT = [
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

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function endOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999),
  );
}

/**
 * Formats a UTC date range as a concise human-readable period label.
 */
export function formatPeriodLabel(from: Date, to: Date): string {
  const sameYear = from.getUTCFullYear() === to.getUTCFullYear();
  const sameMonth = sameYear && from.getUTCMonth() === to.getUTCMonth();

  if (
    sameMonth &&
    from.getUTCDate() === 1 &&
    to.getUTCDate() === new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate()
  ) {
    return `${MONTH_NAMES_SHORT[from.getUTCMonth()]} ${from.getUTCFullYear()}`;
  }

  const fromStr = `${MONTH_NAMES_SHORT[from.getUTCMonth()]} ${from.getUTCDate()}, ${from.getUTCFullYear()}`;
  const toStr = `${MONTH_NAMES_SHORT[to.getUTCMonth()]} ${to.getUTCDate()}, ${to.getUTCFullYear()}`;
  return `${fromStr} – ${toStr}`;
}

/**
 * Aggregates ledger transactions for financial statements according to LEDGER_RULES.
 */
export function summarizeReportLedgerEntries(
  entries: readonly LedgerEntryInput[],
): LedgerSummaryTotals {
  return summarizeLedgerTransactions(entries);
}

/**
 * Returns the starting calendar year of a configurable financial year containing `now`.
 */
export function getFinancialYearStart(
  now: Date = new Date(),
  financialYearStartMonth = 4,
): number {
  const startMonthZeroIdx = Math.max(1, Math.min(12, Math.trunc(financialYearStartMonth))) - 1;
  const month = now.getUTCMonth();
  return month >= startMonthZeroIdx ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

/**
 * Builds an exact UTC date window for a configurable financial year (default April 1 – March 31).
 */
export function buildFinancialYearWindow(
  fyStartYear: number,
  financialYearStartMonth = 4,
): {
  from: Date;
  to: Date;
  label: string;
} {
  const startMonthZeroIdx = Math.max(1, Math.min(12, Math.trunc(financialYearStartMonth))) - 1;
  const from = new Date(Date.UTC(fyStartYear, startMonthZeroIdx, 1, 0, 0, 0, 0));
  const to = new Date(Date.UTC(fyStartYear + 1, startMonthZeroIdx, 1, 0, 0, 0, 0) - 1);
  if (startMonthZeroIdx === 0) {
    return { from, to, label: `FY ${fyStartYear} (Jan ${fyStartYear} – Dec ${fyStartYear})` };
  }
  const shortNext = String(fyStartYear + 1).slice(-2);
  const startLabel = MONTH_NAMES_SHORT[startMonthZeroIdx];
  const endLabel = MONTH_NAMES_SHORT[(startMonthZeroIdx + 11) % 12];
  return {
    from,
    to,
    label: `FY ${fyStartYear}-${shortNext} (${startLabel} ${fyStartYear} – ${endLabel} ${fyStartYear + 1})`,
  };
}

/**
 * Resolves a report's date range from preset, financial year, timezone, or explicit ISO bounds.
 */
export function resolveReportDateWindow(
  input: {
    preset?: ReportDatePreset;
    from?: string;
    to?: string;
    financialYearStart?: number;
    financialYearStartMonth?: number;
    timezone?: string;
    monthStartDay?: number;
  },
  now: Date = new Date(),
): ResolvedDateWindow {
  const fyStartMonth = input.financialYearStartMonth ?? 4;

  if (typeof input.financialYearStart === 'number') {
    const fy = buildFinancialYearWindow(input.financialYearStart, fyStartMonth);
    return {
      from: fy.from,
      to: fy.to,
      label: fy.label,
      preset: input.preset ?? 'current_fy',
    };
  }

  if (input.timezone && (input.preset === 'this_month' || input.preset === 'current_fy')) {
    const resolved = resolveDateRange({
      preset: input.preset === 'current_fy' ? 'financial_year' : 'month',
      now,
      timezone: input.timezone,
      monthStartDay: input.monthStartDay,
      financialYearStartMonth: fyStartMonth,
    });
    return {
      from: resolved.fromUtc,
      to: resolved.toUtc,
      label: resolved.label,
      preset: input.preset,
    };
  }

  if (input.from && input.to) {
    const parsedFrom = startOfUtcDay(new Date(input.from));
    const parsedTo = endOfUtcDay(new Date(input.to));
    if (!Number.isNaN(parsedFrom.getTime()) && !Number.isNaN(parsedTo.getTime()) && parsedFrom <= parsedTo) {
      return {
        from: parsedFrom,
        to: parsedTo,
        label: formatPeriodLabel(parsedFrom, parsedTo),
        preset: input.preset ?? 'custom',
      };
    }
  }

  const preset: ReportDatePreset = input.preset ?? 'this_month';
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  switch (preset) {
    case 'last_month': {
      const from = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
      const to = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      return { from, to, label: formatPeriodLabel(from, to), preset };
    }
    case 'last_3_months': {
      const from = new Date(Date.UTC(y, m - 2, 1, 0, 0, 0, 0));
      const to = endOfUtcDay(now);
      return { from, to, label: formatPeriodLabel(from, to), preset };
    }
    case 'last_6_months': {
      const from = new Date(Date.UTC(y, m - 5, 1, 0, 0, 0, 0));
      const to = endOfUtcDay(now);
      return { from, to, label: formatPeriodLabel(from, to), preset };
    }
    case 'this_year': {
      const from = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
      const to = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      return { from, to, label: `Calendar Year ${y}`, preset };
    }
    case 'last_year': {
      const from = new Date(Date.UTC(y - 1, 0, 1, 0, 0, 0, 0));
      const to = new Date(Date.UTC(y - 1, 11, 31, 23, 59, 59, 999));
      return { from, to, label: `Calendar Year ${y - 1}`, preset };
    }
    case 'current_fy': {
      const fyStart = getFinancialYearStart(now, fyStartMonth);
      const fy = buildFinancialYearWindow(fyStart, fyStartMonth);
      return { from: fy.from, to: fy.to, label: fy.label, preset };
    }
    case 'previous_fy': {
      const fyStart = getFinancialYearStart(now, fyStartMonth) - 1;
      const fy = buildFinancialYearWindow(fyStart, fyStartMonth);
      return { from: fy.from, to: fy.to, label: fy.label, preset };
    }
    case 'this_month':
    case 'custom':
    default: {
      const from = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
      const to = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      return { from, to, label: formatPeriodLabel(from, to), preset: 'this_month' };
    }
  }
}

/**
 * Computes the comparison period window (previous period or same period last year).
 */
export function resolveCompareDateWindow(
  window: ResolvedDateWindow,
  mode: ReportCompareMode,
): { from: Date; to: Date; label: string } | null {
  if (mode === 'none') return null;

  if (mode === 'previous_year') {
    const from = new Date(window.from.getTime());
    from.setUTCFullYear(from.getUTCFullYear() - 1);
    const to = new Date(window.to.getTime());
    to.setUTCFullYear(to.getUTCFullYear() - 1);
    return {
      from,
      to,
      label: formatPeriodLabel(from, to),
    };
  }

  // previous_period: preserve calendar month alignment for full-month presets
  if (window.preset === 'this_month' || window.preset === 'last_month') {
    const y = window.from.getUTCFullYear();
    const m = window.from.getUTCMonth();
    const from = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
    const to = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
    return { from, to, label: formatPeriodLabel(from, to) };
  }

  if (window.preset === 'this_year' || window.preset === 'last_year') {
    const prevYear = window.from.getUTCFullYear() - 1;
    const from = new Date(Date.UTC(prevYear, 0, 1, 0, 0, 0, 0));
    const to = new Date(Date.UTC(prevYear, 11, 31, 23, 59, 59, 999));
    return { from, to, label: `Calendar Year ${prevYear}` };
  }

  if (window.preset === 'current_fy' || window.preset === 'previous_fy') {
    const prevFyStart = window.from.getUTCFullYear() - 1;
    return buildFinancialYearWindow(prevFyStart);
  }

  const spanMs = Math.max(24 * 60 * 60 * 1000, window.to.getTime() - window.from.getTime() + 1);
  const to = new Date(window.from.getTime() - 1);
  const from = startOfUtcDay(new Date(to.getTime() - spanMs + 1));
  return {
    from,
    to: endOfUtcDay(to),
    label: formatPeriodLabel(from, to),
  };
}

/**
 * Splits a wide date window into bounded chunks (<= MAX_CHUNK_DAYS each) so heavy
 * MongoDB aggregation pipelines run predictably within memory and latency budgets.
 */
export function splitDateRangeIntoChunks(
  from: Date,
  to: Date,
  maxChunkDays: number = REPORT_LIMITS.MAX_CHUNK_DAYS,
): DateChunk[] {
  const safeMaxDays = Math.max(1, Math.trunc(maxChunkDays));
  const chunkMs = safeMaxDays * 24 * 60 * 60 * 1000;

  if (to.getTime() - from.getTime() <= chunkMs) {
    return [{ from, to }];
  }

  const chunks: DateChunk[] = [];
  let cursor = from.getTime();
  const endMs = to.getTime();

  while (cursor <= endMs) {
    const chunkEnd = Math.min(endMs, cursor + chunkMs - 1);
    chunks.push({
      from: new Date(cursor),
      to: new Date(chunkEnd),
    });
    cursor = chunkEnd + 1;
  }

  return chunks;
}

/**
 * Computes exact integer minor-unit delta and percentage change between current and previous values.
 */
export function computeDeltaMetric(
  currentMinor: number,
  previousMinor: number,
): { deltaMinor: number; deltaPercent: number } {
  const current = Math.trunc(currentMinor);
  const previous = Math.trunc(previousMinor);
  return {
    deltaMinor: current - previous,
    deltaPercent: percentageDelta(current, previous),
  };
}

/**
 * Neutralizes spreadsheet formula injection for CSV and Excel string cells.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  const trimmed = value.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

/**
 * Escapes a single CSV field cleanly according to RFC 4180 after formula neutralization.
 */
export function escapeCsvField(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  const safe = sanitizeSpreadsheetCell(raw);
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Determines whether a category name matches default tax-deductible heuristics
 * when the user has not explicitly configured deductibleCategoryIds.
 */
export function isDefaultDeductibleCategoryName(categoryName: string): boolean {
  const lower = categoryName.toLowerCase();
  return DEFAULT_DEDUCTIBLE_CATEGORY_KEYWORDS.some((keyword) => lower.includes(keyword));
}

/**
 * Computes the next scheduled UTC execution timestamp for weekly or monthly report emails.
 */
export function computeNextScheduleRunAt(
  input: {
    frequency: ReportScheduleFrequency;
    dayOfWeek: number;
    dayOfMonth: number;
  },
  fromDate: Date = new Date(),
): Date {
  const base = new Date(
    Date.UTC(
      fromDate.getUTCFullYear(),
      fromDate.getUTCMonth(),
      fromDate.getUTCDate(),
      6,
      30,
      0,
      0,
    ),
  );

  if (input.frequency === 'weekly') {
    const targetDay = Math.max(0, Math.min(6, Math.trunc(input.dayOfWeek)));
    let diff = (targetDay - base.getUTCDay() + 7) % 7;
    if (diff === 0 && base.getTime() <= fromDate.getTime()) {
      diff = 7;
    }
    base.setUTCDate(base.getUTCDate() + diff);
    return base;
  }

  const targetDom = Math.max(1, Math.min(28, Math.trunc(input.dayOfMonth)));
  const candidate = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), targetDom, 6, 30, 0, 0),
  );
  if (candidate.getTime() <= fromDate.getTime()) {
    return new Date(
      Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, targetDom, 6, 30, 0, 0),
    );
  }
  return candidate;
}

/**
 * Lists all YYYY-MM month keys covered by a UTC date window (inclusive).
 */
export function enumerateMonthKeys(from: Date, to: Date): string[] {
  const keys: string[] = [];
  let y = from.getUTCFullYear();
  let m = from.getUTCMonth();
  const endY = to.getUTCFullYear();
  const endM = to.getUTCMonth();

  while (y < endY || (y === endY && m <= endM)) {
    keys.push(`${y}-${String(m + 1).padStart(2, '0')}`);
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    if (keys.length >= 120) break;
  }
  return keys;
}

/**
 * Formats a YYYY-MM key into a compact label such as "Apr 26".
 */
export function formatMonthKeyLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const monthIdx = Number(mStr) - 1;
  if (!yStr || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${MONTH_NAMES_SHORT[monthIdx]} ${yStr.slice(-2)}`;
}

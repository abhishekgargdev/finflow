import { APP_CONFIG } from '@/constants/app';
import { WORKSPACE_DEFAULTS, type WeekStartDay } from '@/constants/tenancy';

export interface DateRangeValue {
  from: Date;
  to: Date;
}

export type DateRangePreset = '7d' | '30d' | '90d' | 'mtd' | 'ytd';

export type FinancialPeriodPreset =
  | 'today'
  | 'week'
  | 'month'
  | 'quarter'
  | 'financial_year'
  | 'custom';

export type ComparisonPeriodMode = 'previous_period' | 'same_period_last_year';

export interface LocalCalendarParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0=Sun..6=Sat
}

export interface ResolveDateRangeInput {
  preset?: FinancialPeriodPreset;
  now?: Date;
  timezone?: string;
  monthStartDay?: number;
  weekStartsOn?: WeekStartDay;
  financialYearStartMonth?: number;
  customFrom?: string;
  customTo?: string;
  compareMode?: ComparisonPeriodMode;
}

export interface ResolvedPeriodRange {
  preset: FinancialPeriodPreset;
  timezone: string;
  fromUtc: Date;
  toUtc: Date;
  fromDateKey: string;
  toDateKey: string;
  label: string;
  comparison?: {
    mode: ComparisonPeriodMode;
    fromUtc: Date;
    toUtc: Date;
    fromDateKey: string;
    toDateKey: string;
    label: string;
  };
}

const WEEKDAY_TOKEN_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const WEEK_START_DAY_INDEX: Record<WeekStartDay, number> = {
  sunday: 0,
  monday: 1,
  saturday: 6,
};

/**
 * Validates an IANA timezone string before passing it to Intl.DateTimeFormat.
 */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts wall-clock year/month/day/hour/minute/second/weekday inside an IANA timezone.
 */
export function getLocalCalendarParts(
  value: Date | string | number,
  timeZone: string = WORKSPACE_DEFAULTS.TIMEZONE,
): LocalCalendarParts {
  const date = value instanceof Date ? value : new Date(value);
  const safeTz = isValidTimeZone(timeZone) ? timeZone : WORKSPACE_DEFAULTS.TIMEZONE;

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getNum = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');
  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const rawHour = getNum('hour');

  return {
    year: getNum('year'),
    month: getNum('month'),
    day: getNum('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: getNum('minute'),
    second: getNum('second'),
    weekday: WEEKDAY_TOKEN_MAP[weekdayStr] ?? 1,
  };
}

/**
 * Converts a calendar wall-clock timestamp in `timeZone` into an exact UTC Date instance.
 */
export function zonedWallTimeToUtc(
  parts: {
    year: number;
    month: number; // 1..12
    day: number; // 1..31
    hour?: number;
    minute?: number;
    second?: number;
    ms?: number;
  },
  timeZone: string = WORKSPACE_DEFAULTS.TIMEZONE,
): Date {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : WORKSPACE_DEFAULTS.TIMEZONE;
  const targetMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
    parts.ms ?? 0,
  );

  // Two-pass fixed-point offset refinement handles DST and half-hour zones (+05:30)
  let guess = targetMs;
  for (let i = 0; i < 2; i += 1) {
    const local = getLocalCalendarParts(new Date(guess), safeTz);
    const actualAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      local.second,
      parts.ms ?? 0,
    );
    const delta = targetMs - actualAsUtc;
    if (delta === 0) break;
    guess += delta;
  }

  return new Date(guess);
}

function addCalendarDays(
  cal: { year: number; month: number; day: number },
  deltaDays: number,
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(cal.year, cal.month - 1, cal.day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function addCalendarMonths(
  cal: { year: number; month: number; day: number },
  deltaMonths: number,
): { year: number; month: number; day: number } {
  const zeroMonth = cal.month - 1 + deltaMonths;
  const targetYear = cal.year + Math.floor(zeroMonth / 12);
  const normalizedMonth = ((zeroMonth % 12) + 12) % 12;
  const maxDayInMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return {
    year: targetYear,
    month: normalizedMonth + 1,
    day: Math.min(cal.day, maxDayInMonth),
  };
}

function formatCalendarKey(cal: { year: number; month: number; day: number }): string {
  return `${cal.year}-${String(cal.month).padStart(2, '0')}-${String(cal.day).padStart(2, '0')}`;
}

function parseIsoCalendarDate(raw: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Resolves exact timezone-aware UTC bounds and comparison windows using workspace
 * settings (`timezone`, `monthStartDay`, `weekStartsOn`, `financialYearStartMonth`).
 */
export function resolveDateRange(input: ResolveDateRangeInput = {}): ResolvedPeriodRange {
  const preset: FinancialPeriodPreset = input.preset ?? 'month';
  const now = input.now ?? new Date();
  const timezone =
    input.timezone && isValidTimeZone(input.timezone)
      ? input.timezone
      : WORKSPACE_DEFAULTS.TIMEZONE;
  const monthStartDay = Math.max(1, Math.min(28, Math.trunc(input.monthStartDay ?? 1)));
  const weekStartsOn = input.weekStartsOn ?? WORKSPACE_DEFAULTS.WEEK_STARTS_ON;
  const fyStartMonth = Math.max(
    1,
    Math.min(12, Math.trunc(input.financialYearStartMonth ?? 4)),
  );

  const localNow = getLocalCalendarParts(now, timezone);

  let startCal: { year: number; month: number; day: number };
  let endCal: { year: number; month: number; day: number };
  let label: string;

  if (preset === 'today') {
    startCal = { year: localNow.year, month: localNow.month, day: localNow.day };
    endCal = { ...startCal };
    label = `Today (${formatCalendarKey(startCal)})`;
  } else if (preset === 'week') {
    const startWeekday = WEEK_START_DAY_INDEX[weekStartsOn];
    const diff = (localNow.weekday - startWeekday + 7) % 7;
    startCal = addCalendarDays(
      { year: localNow.year, month: localNow.month, day: localNow.day },
      -diff,
    );
    endCal = addCalendarDays(startCal, 6);
    label = `${formatCalendarKey(startCal)} – ${formatCalendarKey(endCal)}`;
  } else if (preset === 'quarter') {
    const qIndex = Math.floor((localNow.month - 1) / 3);
    const qStartMonth = qIndex * 3 + 1;
    startCal = { year: localNow.year, month: qStartMonth, day: 1 };
    const nextQStart = addCalendarMonths(startCal, 3);
    endCal = addCalendarDays(nextQStart, -1);
    label = `Q${qIndex + 1} ${localNow.year}`;
  } else if (preset === 'financial_year') {
    const fyStartYear =
      localNow.month >= fyStartMonth ? localNow.year : localNow.year - 1;
    startCal = { year: fyStartYear, month: fyStartMonth, day: 1 };
    const nextFyStart = { year: fyStartYear + 1, month: fyStartMonth, day: 1 };
    endCal = addCalendarDays(nextFyStart, -1);
    label =
      fyStartMonth === 1
        ? `FY ${fyStartYear}`
        : `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`;
  } else if (preset === 'custom' && input.customFrom && input.customTo) {
    const parsedFrom = parseIsoCalendarDate(input.customFrom);
    const parsedTo = parseIsoCalendarDate(input.customTo);
    if (parsedFrom && parsedTo) {
      startCal = parsedFrom;
      endCal = parsedTo;
    } else {
      startCal = { year: localNow.year, month: localNow.month, day: 1 };
      endCal = addCalendarDays(addCalendarMonths(startCal, 1), -1);
    }
    label = `${formatCalendarKey(startCal)} – ${formatCalendarKey(endCal)}`;
  } else {
    // 'month' respecting monthStartDay
    if (monthStartDay === 1) {
      startCal = { year: localNow.year, month: localNow.month, day: 1 };
      endCal = addCalendarDays(addCalendarMonths(startCal, 1), -1);
    } else if (localNow.day >= monthStartDay) {
      startCal = { year: localNow.year, month: localNow.month, day: monthStartDay };
      endCal = addCalendarDays(addCalendarMonths(startCal, 1), -1);
    } else {
      startCal = addCalendarMonths(
        { year: localNow.year, month: localNow.month, day: monthStartDay },
        -1,
      );
      endCal = addCalendarDays(
        { year: localNow.year, month: localNow.month, day: monthStartDay },
        -1,
      );
    }
    label = `${formatCalendarKey(startCal)} – ${formatCalendarKey(endCal)}`;
  }

  const fromUtc = zonedWallTimeToUtc(
    { ...startCal, hour: 0, minute: 0, second: 0, ms: 0 },
    timezone,
  );
  const toUtc = zonedWallTimeToUtc(
    { ...endCal, hour: 23, minute: 59, second: 59, ms: 999 },
    timezone,
  );

  let comparison: ResolvedPeriodRange['comparison'];
  if (input.compareMode === 'same_period_last_year') {
    const compStart = addCalendarMonths(startCal, -12);
    const compEnd = addCalendarMonths(endCal, -12);
    comparison = {
      mode: 'same_period_last_year',
      fromUtc: zonedWallTimeToUtc({ ...compStart, hour: 0, minute: 0, second: 0, ms: 0 }, timezone),
      toUtc: zonedWallTimeToUtc({ ...compEnd, hour: 23, minute: 59, second: 59, ms: 999 }, timezone),
      fromDateKey: formatCalendarKey(compStart),
      toDateKey: formatCalendarKey(compEnd),
      label: `${formatCalendarKey(compStart)} – ${formatCalendarKey(compEnd)}`,
    };
  } else if (input.compareMode === 'previous_period') {
    let compStart: { year: number; month: number; day: number };
    let compEnd: { year: number; month: number; day: number };
    if (preset === 'month') {
      compStart = addCalendarMonths(startCal, -1);
      compEnd = addCalendarDays(startCal, -1);
    } else if (preset === 'quarter') {
      compStart = addCalendarMonths(startCal, -3);
      compEnd = addCalendarDays(startCal, -1);
    } else if (preset === 'financial_year') {
      compStart = addCalendarMonths(startCal, -12);
      compEnd = addCalendarDays(startCal, -1);
    } else if (preset === 'week') {
      compStart = addCalendarDays(startCal, -7);
      compEnd = addCalendarDays(startCal, -1);
    } else {
      const startMs = Date.UTC(startCal.year, startCal.month - 1, startCal.day);
      const endMs = Date.UTC(endCal.year, endCal.month - 1, endCal.day);
      const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
      compEnd = addCalendarDays(startCal, -1);
      compStart = addCalendarDays(startCal, -spanDays);
    }

    comparison = {
      mode: 'previous_period',
      fromUtc: zonedWallTimeToUtc({ ...compStart, hour: 0, minute: 0, second: 0, ms: 0 }, timezone),
      toUtc: zonedWallTimeToUtc({ ...compEnd, hour: 23, minute: 59, second: 59, ms: 999 }, timezone),
      fromDateKey: formatCalendarKey(compStart),
      toDateKey: formatCalendarKey(compEnd),
      label: `${formatCalendarKey(compStart)} – ${formatCalendarKey(compEnd)}`,
    };
  }

  return {
    preset,
    timezone,
    fromUtc,
    toUtc,
    fromDateKey: formatCalendarKey(startCal),
    toDateKey: formatCalendarKey(endCal),
    label,
    ...(comparison ? { comparison } : {}),
  };
}

/**
 * Converts a Date or ISO string into a canonical UTC ISO-8601 timestamp for storage.
 */
export function toUtcIso(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid date value: ${String(value)}`);
  }
  return date.toISOString();
}

/**
 * Formats a UTC date into the user's preferred timezone (short readable date).
 */
export function formatDate(
  value: Date | string | number,
  options: {
    timeZone?: string;
    locale?: string;
    style?: 'short' | 'medium' | 'long';
  } = {},
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const timeZone =
    options.timeZone && isValidTimeZone(options.timeZone)
      ? options.timeZone
      : APP_CONFIG.DEFAULT_TIMEZONE;
  const locale = options.locale ?? APP_CONFIG.DEFAULT_LOCALE;
  const style = options.style ?? 'medium';

  const formatOptions: Intl.DateTimeFormatOptions =
    style === 'short'
      ? { day: '2-digit', month: 'short', timeZone }
      : style === 'long'
        ? { day: '2-digit', month: 'long', year: 'numeric', timeZone }
        : { day: '2-digit', month: 'short', year: 'numeric', timeZone };

  return new Intl.DateTimeFormat(locale, formatOptions).format(date);
}

/**
 * Formats a UTC date with time in the user's timezone.
 */
export function formatDateTime(
  value: Date | string | number,
  timeZone: string = APP_CONFIG.DEFAULT_TIMEZONE,
  locale: string = APP_CONFIG.DEFAULT_LOCALE,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const safeTz = isValidTimeZone(timeZone) ? timeZone : APP_CONFIG.DEFAULT_TIMEZONE;
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: safeTz,
  }).format(date);
}

/**
 * Returns a human-friendly relative time label (e.g. "Today", "Yesterday", "3 days ago").
 */
export function formatRelativeDate(
  value: Date | string | number,
  now: Date = new Date(),
  locale: string = APP_CONFIG.DEFAULT_LOCALE,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const diffMs = date.getTime() - now.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (Math.abs(diffDays) <= 7) {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    return rtf.format(diffDays, 'day');
  }

  return formatDate(date, { locale });
}

/**
 * Returns UTC start and end bounds for standard analytics range presets.
 */
export function getDateRangePreset(preset: DateRangePreset, reference: Date = new Date()): DateRangeValue {
  const end = new Date(
    Date.UTC(
      reference.getUTCFullYear(),
      reference.getUTCMonth(),
      reference.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );

  const start = new Date(end);
  start.setUTCHours(0, 0, 0, 0);

  switch (preset) {
    case '7d':
      start.setUTCDate(start.getUTCDate() - 6);
      break;
    case '30d':
      start.setUTCDate(start.getUTCDate() - 29);
      break;
    case '90d':
      start.setUTCDate(start.getUTCDate() - 89);
      break;
    case 'mtd':
      start.setUTCDate(1);
      break;
    case 'ytd':
      start.setUTCMonth(0, 1);
      break;
  }

  return { from: start, to: end };
}

/**
 * Formats a Date into YYYY-MM-DD for native input controls without local-offset drift.
 */
export function toInputDateString(value: Date | string | null | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

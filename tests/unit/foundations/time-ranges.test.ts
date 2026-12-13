import { describe, expect, it } from 'vitest';
import { getLocalCalendarParts, resolveDateRange, zonedWallTimeToUtc } from '@/lib/date';
import { resolveDashboardDateRange } from '@/modules/dashboard/calculations';
import { resolveReportDateWindow } from '@/modules/reports/calculations';

describe('Timezone-Aware Calendar & Financial Period Ranges', () => {
  it('converts Asia/Kolkata (+05:30) wall clock boundaries to exact UTC instants', () => {
    // 2026-04-01 00:00:00 IST === 2026-03-31 18:30:00.000 UTC
    const startUtc = zonedWallTimeToUtc(
      { year: 2026, month: 4, day: 1, hour: 0, minute: 0, second: 0, ms: 0 },
      'Asia/Kolkata',
    );
    expect(startUtc.toISOString()).toBe('2026-03-31T18:30:00.000Z');

    const localBack = getLocalCalendarParts(startUtc, 'Asia/Kolkata');
    expect(localBack.year).toBe(2026);
    expect(localBack.month).toBe(4);
    expect(localBack.day).toBe(1);
    expect(localBack.hour).toBe(0);
    expect(localBack.minute).toBe(0);
  });

  it('resolves monthStartDay > 1 cycles across month rollovers', () => {
    // 2026-04-05T10:00:00Z in IST with monthStartDay=10 -> cycle 2026-03-10 to 2026-04-09
    const earlyMonth = resolveDateRange({
      preset: 'month',
      now: new Date('2026-04-05T10:00:00.000Z'),
      timezone: 'Asia/Kolkata',
      monthStartDay: 10,
      compareMode: 'previous_period',
    });
    expect(earlyMonth.fromDateKey).toBe('2026-03-10');
    expect(earlyMonth.toDateKey).toBe('2026-04-09');
    expect(earlyMonth.comparison?.fromDateKey).toBe('2026-02-10');
    expect(earlyMonth.comparison?.toDateKey).toBe('2026-03-09');

    // 2026-04-12T10:00:00Z in IST with monthStartDay=10 -> cycle 2026-04-10 to 2026-05-09
    const midMonth = resolveDateRange({
      preset: 'month',
      now: new Date('2026-04-12T10:00:00.000Z'),
      timezone: 'Asia/Kolkata',
      monthStartDay: 10,
    });
    expect(midMonth.fromDateKey).toBe('2026-04-10');
    expect(midMonth.toDateKey).toBe('2026-05-09');
  });

  it('resolves week, quarter, financial_year (April default), and same_period_last_year', () => {
    // 2026-02-15 is Sunday in Q1, inside FY 2025-26 (April 2025 – March 2026)
    const now = new Date('2026-02-15T12:00:00.000Z');

    const fy = resolveDateRange({
      preset: 'financial_year',
      now,
      timezone: 'Asia/Kolkata',
      financialYearStartMonth: 4,
      compareMode: 'same_period_last_year',
    });
    expect(fy.fromDateKey).toBe('2025-04-01');
    expect(fy.toDateKey).toBe('2026-03-31');
    expect(fy.label).toBe('FY 2025-26');
    expect(fy.comparison?.fromDateKey).toBe('2024-04-01');
    expect(fy.comparison?.toDateKey).toBe('2025-03-31');

    const weekMonday = resolveDateRange({
      preset: 'week',
      now,
      timezone: 'UTC',
      weekStartsOn: 'monday',
    });
    expect(weekMonday.fromDateKey).toBe('2026-02-09');
    expect(weekMonday.toDateKey).toBe('2026-02-15');

    const quarter = resolveDateRange({
      preset: 'quarter',
      now,
      timezone: 'UTC',
    });
    expect(quarter.fromDateKey).toBe('2026-01-01');
    expect(quarter.toDateKey).toBe('2026-03-31');
    expect(quarter.label).toBe('Q1 2026');
  });

  it('wires timezone & workspace fiscal settings into dashboard and report date resolvers', () => {
    const now = new Date('2026-04-01T00:00:00.000Z'); // Still 05:30 IST on April 1
    const dash = resolveDashboardDateRange('this_month', undefined, undefined, now, {
      timezone: 'Asia/Kolkata',
      monthStartDay: 1,
    });
    expect(dash.fromUtc.toISOString()).toBe('2026-03-31T18:30:00.000Z');

    const reportFy = resolveReportDateWindow(
      {
        preset: 'current_fy',
        timezone: 'Asia/Kolkata',
        financialYearStartMonth: 4,
      },
      new Date('2026-03-31T20:00:00.000Z'), // Already 2026-04-01 01:30 IST -> FY 2026-27
    );
    expect(reportFy.label).toBe('FY 2026-27');
  });
});

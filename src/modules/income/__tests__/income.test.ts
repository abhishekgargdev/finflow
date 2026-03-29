import { describe, expect, it } from 'bun:test';
import {
  buildIncomeSummaryMetrics,
  buildRecurrenceOccurrenceKey,
  collectDueOccurrences,
  computeIncomeBalanceDeltas,
  computeNextRecurrenceDate,
  isDateWithinOneYearAhead,
  resolveIncomeMonthWindows,
} from '@/modules/income/calculations';
import {
  bulkIncomeSchema,
  createIncomeSchema,
  listIncomeQuerySchema,
} from '@/modules/income/schema';

describe('Income recurrence & balance calculations', () => {
  it('enforces date not beyond 1 year ahead', () => {
    const now = new Date('2026-04-10T00:00:00.000Z');
    expect(isDateWithinOneYearAhead(new Date('2026-04-10T00:00:00.000Z'), now)).toBe(true);
    expect(isDateWithinOneYearAhead(new Date('2027-04-10T00:00:00.000Z'), now)).toBe(true);
    expect(isDateWithinOneYearAhead(new Date('2027-04-13T00:00:00.000Z'), now)).toBe(false);
  });

  it('advances recurrence dates across daily, weekly, monthly (end-of-month clamp), and yearly rules', () => {
    const jan31 = new Date('2026-01-31T08:00:00.000Z');
    expect(computeNextRecurrenceDate(jan31, 'daily', 3).toISOString()).toBe(
      '2026-02-03T08:00:00.000Z',
    );
    expect(computeNextRecurrenceDate(jan31, 'weekly', 2).toISOString()).toBe(
      '2026-02-14T08:00:00.000Z',
    );
    // Clamps cleanly to Feb 28 in non-leap year 2026
    expect(computeNextRecurrenceDate(jan31, 'monthly', 1).toISOString()).toBe(
      '2026-02-28T08:00:00.000Z',
    );
    // Clamps Feb 29 leap year to Feb 28 next year
    const leapDay = new Date('2024-02-29T00:00:00.000Z');
    expect(computeNextRecurrenceDate(leapDay, 'yearly', 1).toISOString()).toBe(
      '2025-02-28T00:00:00.000Z',
    );
  });

  it('collects due recurring occurrences up to asOf and respects endDate', () => {
    const rule = {
      frequency: 'monthly' as const,
      interval: 1,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-03-15T00:00:00.000Z'),
      nextRunAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const result = collectDueOccurrences(rule, new Date('2026-04-10T00:00:00.000Z'));
    expect(result.occurrences.map((d) => d.toISOString().slice(0, 10))).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ]);
    // April 1 is past endDate (March 15), so nextRunAt completes as null
    expect(result.nextRunAt).toBeNull();
  });

  it('generates deterministic idempotency keys per template and UTC calendar day', () => {
    const key = buildRecurrenceOccurrenceKey(
      '65f1b0000000000000000201',
      new Date('2026-05-01T04:30:00.000Z'),
    );
    expect(key).toBe('65f1b0000000000000000201:2026-05-01');
  });

  it('computes exact integer account balance deltas across create, edit, account transfer, delete, and restore', () => {
    // Create received income
    const onCreate = computeIncomeBalanceDeltas(null, {
      accountId: 'acc-1',
      amount: 500_000,
      status: 'received',
      deleted: false,
    });
    expect(onCreate.get('acc-1')).toBe(500_000);

    // Scheduled income does not change balance
    const onScheduled = computeIncomeBalanceDeltas(null, {
      accountId: 'acc-1',
      amount: 500_000,
      status: 'scheduled',
      deleted: false,
    });
    expect(onScheduled.size).toBe(0);

    // Move income from acc-1 (500_000) to acc-2 (650_000)
    const onMove = computeIncomeBalanceDeltas(
      { accountId: 'acc-1', amount: 500_000, status: 'received', deleted: false },
      { accountId: 'acc-2', amount: 650_000, status: 'received', deleted: false },
    );
    expect(onMove.get('acc-1')).toBe(-500_000);
    expect(onMove.get('acc-2')).toBe(650_000);

    // Soft-delete reverses credit
    const onDelete = computeIncomeBalanceDeltas(
      { accountId: 'acc-2', amount: 650_000, status: 'received', deleted: false },
      null,
    );
    expect(onDelete.get('acc-2')).toBe(-650_000);

    // Restore re-credits account
    const onRestore = computeIncomeBalanceDeltas(
      { accountId: 'acc-2', amount: 650_000, status: 'received', deleted: true },
      { accountId: 'acc-2', amount: 650_000, status: 'received', deleted: false },
    );
    expect(onRestore.get('acc-2')).toBe(650_000);
  });

  it('builds 6-month sparkline and month-over-month change % accurately', () => {
    const windows = resolveIncomeMonthWindows('2026-04');
    expect(windows.monthKey).toBe('2026-04');
    expect(windows.sparklineMonths).toHaveLength(6);
    expect(windows.sparklineMonths[0].monthKey).toBe('2025-11');
    expect(windows.sparklineMonths[5].monthKey).toBe('2026-04');

    const monthlyTotals = new Map([
      ['2026-03', { totalMinor: 10_000_000, count: 1 }],
      ['2026-04', { totalMinor: 12_500_000, count: 2 }],
    ]);

    const summary = buildIncomeSummaryMetrics({
      thisMonthMinor: 12_500_000,
      lastMonthMinor: 10_000_000,
      thisMonthCount: 2,
      recurringActiveCount: 1,
      topSource: { title: 'Salary', totalMinor: 10_000_000, count: 1 },
      monthlyTotals,
      sparklineMonths: windows.sparklineMonths,
    });

    expect(summary.changePercent).toBe(25);
    expect(summary.sparkline[5].totalMinor).toBe(12_500_000);
    expect(summary.sparkline[0].totalMinor).toBe(0);
  });
});

describe('Income Zod validation schemas', () => {
  const validBase = {
    accountId: '65f1a0000000000000000101',
    categoryId: '65f1c0000000000000000301',
    amount: 250_000,
    date: new Date().toISOString(),
    title: 'Freelance Milestone',
  };

  it('rejects non-positive or floating-point amounts and unsafe attachment URLs', () => {
    expect(createIncomeSchema.safeParse({ ...validBase, amount: 0 }).success).toBe(false);
    expect(createIncomeSchema.safeParse({ ...validBase, amount: 125.5 }).success).toBe(false);

    const xssAttachment = createIncomeSchema.safeParse({
      ...validBase,
      attachments: [{ name: 'bad', url: 'javascript:alert(1)' }],
    });
    expect(xssAttachment.success).toBe(false);

    const safeAttachment = createIncomeSchema.safeParse({
      ...validBase,
      attachments: [{ name: 'Invoice', url: 'https://example.com/inv.pdf' }],
    });
    expect(safeAttachment.success).toBe(true);
  });

  it('requires recurrenceRule when isRecurring is true and validates bulk actions', () => {
    const missingRule = createIncomeSchema.safeParse({
      ...validBase,
      isRecurring: true,
    });
    expect(missingRule.success).toBe(false);

    const validBulkChange = bulkIncomeSchema.safeParse({
      action: 'change_category',
      ids: ['65f1b0000000000000000201', '65f1b0000000000000000202'],
      categoryId: '65f1c0000000000000000301',
    });
    expect(validBulkChange.success).toBe(true);

    const badAmountRange = listIncomeQuerySchema.safeParse({
      minAmount: 500_000,
      maxAmount: 100_000,
    });
    expect(badAmountRange.success).toBe(false);
  });
});

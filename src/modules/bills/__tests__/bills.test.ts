import { describe, expect, it } from 'bun:test';
import {
  buildDeterministicUnusedHints,
  clampUtcMonthDay,
  detectRecurringSubscriptionsFromExpenses,
  generateBillOccurrencesInRange,
  matchReminderTrigger,
  normalizeBillCadenceCost,
  resolveNextBillCycle,
  toUtcDateKey,
} from '../calculations';
import { createBillSchema, rescheduleCalendarEventSchema, safeExternalUrlSchema } from '../schema';

describe('Bills cadence normalization & calendar clamping', () => {
  it('normalizes monthly, quarterly, yearly, and custom cadences to integer minor units', () => {
    expect(normalizeBillCadenceCost(64900, 'monthly')).toEqual({
      monthlyMinor: 64900,
      yearlyMinor: 778800,
    });
    expect(normalizeBillCadenceCost(300000, 'quarterly')).toEqual({
      monthlyMinor: 100000,
      yearlyMinor: 1200000,
    });
    expect(normalizeBillCadenceCost(1200000, 'yearly')).toEqual({
      monthlyMinor: 100000,
      yearlyMinor: 1200000,
    });
    const custom = normalizeBillCadenceCost(100000, 'custom', 73);
    expect(custom.yearlyMinor).toBe(500000);
    expect(Number.isInteger(custom.monthlyMinor)).toBe(true);
  });

  it('clamps month-end dueDay (31) accurately across February and 30-day months', () => {
    expect(toUtcDateKey(clampUtcMonthDay(2026, 1, 31))).toBe('2026-02-28');
    expect(toUtcDateKey(clampUtcMonthDay(2028, 1, 31))).toBe('2028-02-29'); // leap year
    expect(toUtcDateKey(clampUtcMonthDay(2026, 3, 31))).toBe('2026-04-30');
  });

  it('generates recurring occurrences and applies one-off reschedule overrides without altering other cycles', () => {
    const occurrences = generateBillOccurrencesInRange(
      {
        frequency: 'monthly',
        customIntervalDays: null,
        dueDay: 10,
        dueDate: null,
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: null,
        dueDateOverrides: [
          {
            originalDueDateKey: '2026-03-10',
            rescheduledDate: new Date('2026-03-14T00:00:00.000Z'),
          },
        ],
      },
      new Date('2026-02-01T00:00:00.000Z'),
      new Date('2026-04-30T00:00:00.000Z'),
    );

    expect(occurrences.map((o) => toUtcDateKey(o.effectiveDate))).toEqual([
      '2026-02-10',
      '2026-03-14',
      '2026-04-10',
    ]);
    expect(occurrences[1].isRescheduled).toBe(true);
    expect(occurrences[1].originalDueDateKey).toBe('2026-03-10');
    expect(occurrences[2].isRescheduled).toBe(false);
  });
});

describe('Next bill cycle resolution & reminder triggers', () => {
  it('advances past paid and skipped cycles and flags overdue unpaid cycles', () => {
    const bill = {
      frequency: 'monthly' as const,
      customIntervalDays: null,
      dueDay: 5,
      dueDate: null,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: null,
    };

    const overdueCycle = resolveNextBillCycle(
      bill,
      [{ dueDateKey: '2026-11-05', status: 'paid', snoozedUntil: null }],
      new Date('2026-12-10T00:00:00.000Z'),
    );
    expect(overdueCycle.originalDueDateKey).toBe('2026-12-05');
    expect(overdueCycle.status).toBe('overdue');
    expect(overdueCycle.daysUntilDue).toBe(-5);

    const upcomingAfterSkip = resolveNextBillCycle(
      bill,
      [
        { dueDateKey: '2026-11-05', status: 'paid', snoozedUntil: null },
        { dueDateKey: '2026-12-05', status: 'skipped', snoozedUntil: null },
      ],
      new Date('2026-12-10T00:00:00.000Z'),
    );
    expect(upcomingAfterSkip.originalDueDateKey).toBe('2027-01-05');
    expect(upcomingAfterSkip.status).toBe('upcoming');
    expect(upcomingAfterSkip.daysUntilDue).toBe(26);
  });

  it('respects snoozedUntil when computing days until due', () => {
    const snoozed = resolveNextBillCycle(
      {
        frequency: 'monthly',
        customIntervalDays: null,
        dueDay: 10,
        dueDate: null,
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: null,
      },
      [
        { dueDateKey: '2026-11-10', status: 'paid', snoozedUntil: null },
        {
          dueDateKey: '2026-12-10',
          status: 'upcoming',
          snoozedUntil: new Date('2026-12-18T00:00:00.000Z'),
        },
      ],
      new Date('2026-12-14T00:00:00.000Z'),
    );

    expect(snoozed.status).toBe('upcoming');
    expect(snoozed.daysUntilDue).toBe(4);
  });

  it('matches reminderDaysBefore, due today, and overdue cadences accurately', () => {
    expect(matchReminderTrigger(3, [7, 3, 1])).toEqual({ trigger: 'reminder', daysOffset: 3 });
    expect(matchReminderTrigger(2, [7, 3, 1])).toBeNull();
    expect(matchReminderTrigger(0, [7, 3, 1])).toEqual({ trigger: 'due_today', daysOffset: 0 });
    expect(matchReminderTrigger(-1, [7, 3, 1])).toEqual({ trigger: 'overdue', daysOffset: -1 });
    expect(matchReminderTrigger(-2, [7, 3, 1])).toBeNull();
    expect(matchReminderTrigger(-7, [7, 3, 1])).toEqual({ trigger: 'overdue', daysOffset: -7 });
  });
});

describe('Recurring merchant detection & deterministic unused subscription hints', () => {
  it('detects monthly repeated merchant expenses and excludes already tracked bills', () => {
    const expenses = [
      {
        merchant: 'Spotify India',
        normalizedMerchant: 'spotify india',
        amount: 11900,
        currency: 'INR' as const,
        date: new Date('2026-09-12T00:00:00.000Z'),
        accountId: 'acc1',
        categoryId: 'cat1',
      },
      {
        merchant: 'Spotify India',
        normalizedMerchant: 'spotify india',
        amount: 11900,
        currency: 'INR' as const,
        date: new Date('2026-10-12T00:00:00.000Z'),
        accountId: 'acc1',
        categoryId: 'cat1',
      },
      {
        merchant: 'Spotify India',
        normalizedMerchant: 'spotify india',
        amount: 11900,
        currency: 'INR' as const,
        date: new Date('2026-11-12T00:00:00.000Z'),
        accountId: 'acc1',
        categoryId: 'cat1',
      },
      {
        merchant: 'Netflix',
        normalizedMerchant: 'netflix',
        amount: 64900,
        currency: 'INR' as const,
        date: new Date('2026-10-05T00:00:00.000Z'),
        accountId: 'acc1',
        categoryId: 'cat1',
      },
      {
        merchant: 'Netflix',
        normalizedMerchant: 'netflix',
        amount: 64900,
        currency: 'INR' as const,
        date: new Date('2026-11-05T00:00:00.000Z'),
        accountId: 'acc1',
        categoryId: 'cat1',
      },
    ];

    const detected = detectRecurringSubscriptionsFromExpenses(expenses, new Set(['netflix']));
    expect(detected).toHaveLength(1);
    expect(detected[0].merchant).toBe('Spotify India');
    expect(detected[0].detectedFrequency).toBe('monthly');
    expect(detected[0].confidence).toBe('high');
    expect(detected[0].suggestedDueDay).toBe(12);
  });

  it('flags price hikes, skipped cycles, and unreviewed auto-pays in deterministic audit', () => {
    const hints = buildDeterministicUnusedHints([
      {
        id: 'b1',
        name: 'Cloud Storage Pro',
        provider: 'Drive',
        type: 'subscription',
        amount: 25000,
        currency: 'INR',
        frequency: 'monthly',
        customIntervalDays: null,
        autoPay: true,
        priceHistoryCount: 1,
        latestPriceDeltaPercent: 25,
        categoryName: 'Software',
        paidCountLast180Days: 4,
        skippedCountLast180Days: 0,
      },
      {
        id: 'b2',
        name: 'Gym Membership',
        provider: 'FitClub',
        type: 'subscription',
        amount: 150000,
        currency: 'INR',
        frequency: 'monthly',
        customIntervalDays: null,
        autoPay: false,
        priceHistoryCount: 0,
        latestPriceDeltaPercent: null,
        categoryName: 'Fitness',
        paidCountLast180Days: 1,
        skippedCountLast180Days: 3,
      },
    ]);

    expect(hints).toHaveLength(2);
    expect(hints[0].billId).toBe('b1');
    expect(hints[1].billId).toBe('b2');
  });
});

describe('Bills & Calendar Zod schemas', () => {
  it('rejects javascript: URLs and floating-point amounts', () => {
    expect(safeExternalUrlSchema.safeParse('https://billing.example.com/pay').success).toBe(true);
    expect(safeExternalUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);

    const invalidFloat = createBillSchema.safeParse({
      name: 'Broadband',
      type: 'utility',
      amount: 999.5,
      frequency: 'monthly',
      dueDay: 10,
    });
    expect(invalidFloat.success).toBe(false);

    const validBill = createBillSchema.safeParse({
      name: 'Fiber Broadband',
      type: 'utility',
      amount: 99900,
      frequency: 'monthly',
      dueDay: 10,
      url: 'https://isp.example.com',
    });
    expect(validBill.success).toBe(true);

    const validReschedule = rescheduleCalendarEventSchema.safeParse({
      billId: '675c8a91e4b012a4f0001122',
      originalDueDate: '2026-12-10T00:00:00.000Z',
      newDueDate: '2026-12-15T00:00:00.000Z',
    });
    expect(validReschedule.success).toBe(true);
  });
});

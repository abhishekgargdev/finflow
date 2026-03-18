import { describe, expect, it } from 'bun:test';
import {
  buildMonthlyBalanceTrend,
  computeCreditCardMetrics,
  computeNetWorthSummary,
  computeReconciliationBreakdown,
  maskLast4,
  type MonthlyNetFlowEntry,
} from '@/modules/accounts/calculations';
import {
  adjustBalanceSchema,
  createAccountSchema,
  reorderAccountsSchema,
  transferAccountsSchema,
} from '@/modules/accounts/schema';

describe('Accounts pure financial calculations', () => {
  it('masks last 4 digits safely and handles null/invalid inputs', () => {
    expect(maskLast4('4821')).toBe('•••• 4821');
    expect(maskLast4(null)).toBeNull();
    expect(maskLast4(undefined)).toBeNull();
    expect(maskLast4('12')).toBeNull();
  });

  it('computes credit card utilization, available credit, and due date reminders accurately', () => {
    const metrics = computeCreditCardMetrics({
      type: 'credit_card',
      currentBalance: -4_500_000,
      creditLimit: 20_000_000,
      billingDay: 5,
      dueDay: 25,
      now: new Date('2026-04-20T00:00:00.000Z'),
    });

    expect(metrics).not.toBeNull();
    expect(metrics?.usedMinor).toBe(4_500_000);
    expect(metrics?.creditLimitMinor).toBe(20_000_000);
    expect(metrics?.availableMinor).toBe(15_500_000);
    expect(metrics?.utilizationPercent).toBe(22.5);
    expect(metrics?.status).toBe('healthy');
    expect(metrics?.daysUntilDue).toBe(5);
    expect(metrics?.dueSoon).toBe(true);
    expect(metrics?.dueReminderText).toBe('Due in 5 days (Apr 25)');
  });

  it('handles due today, due tomorrow, and next-month due date rollover', () => {
    const dueToday = computeCreditCardMetrics({
      type: 'credit_card',
      currentBalance: -100_000,
      creditLimit: 500_000,
      billingDay: 1,
      dueDay: 15,
      now: new Date('2026-04-15T12:00:00.000Z'),
    });
    expect(dueToday?.daysUntilDue).toBe(0);
    expect(dueToday?.dueReminderText).toBe('Payment due today');

    const dueTomorrow = computeCreditCardMetrics({
      type: 'credit_card',
      currentBalance: -100_000,
      creditLimit: 500_000,
      billingDay: 1,
      dueDay: 16,
      now: new Date('2026-04-15T00:00:00.000Z'),
    });
    expect(dueTomorrow?.daysUntilDue).toBe(1);
    expect(dueTomorrow?.dueReminderText).toBe('Payment due tomorrow');

    const rolledToNextMonth = computeCreditCardMetrics({
      type: 'credit_card',
      currentBalance: -100_000,
      creditLimit: 500_000,
      billingDay: 1,
      dueDay: 5,
      now: new Date('2026-04-20T00:00:00.000Z'),
    });
    expect(rolledToNextMonth?.nextDueDateIso).toBe('2026-05-05T00:00:00.000Z');
    expect(rolledToNextMonth?.daysUntilDue).toBe(15);
  });

  it('returns null credit card metrics for non-credit accounts', () => {
    expect(
      computeCreditCardMetrics({
        type: 'bank',
        currentBalance: 5_000_000,
        creditLimit: null,
        billingDay: null,
        dueDay: null,
      }),
    ).toBeNull();
  });

  it('computes net worth summary across assets and liabilities while excluding archived accounts', () => {
    const summary = computeNetWorthSummary([
      { type: 'bank', currentBalance: 30_000_000, creditLimit: null, isArchived: false },
      { type: 'cash', currentBalance: 500_000, creditLimit: null, isArchived: false },
      { type: 'credit_card', currentBalance: -5_000_000, creditLimit: 20_000_000, isArchived: false },
      { type: 'savings', currentBalance: 99_900_000, creditLimit: null, isArchived: true },
    ]);

    expect(summary.totalAssetsMinor).toBe(30_500_000);
    expect(summary.totalLiabilitiesMinor).toBe(5_000_000);
    expect(summary.netWorthMinor).toBe(25_500_000);
    expect(summary.totalCreditLimitMinor).toBe(20_000_000);
    expect(summary.totalCreditUsedMinor).toBe(5_000_000);
    expect(summary.creditUtilizationPercent).toBe(25);
    expect(summary.activeAccountsCount).toBe(3);
    expect(summary.archivedAccountsCount).toBe(1);
  });

  it('computes reconciliation breakdown and identifies discrepancy in minor units', () => {
    const reconciled = computeReconciliationBreakdown({
      accountId: 'acc-1',
      openingBalanceMinor: 1_000_000,
      transactionDeltaMinor: 500_000,
      transferInMinor: 100_000,
      transferOutMinor: 250_000,
      transferFeesMinor: 50_000,
      adjustmentDeltaMinor: 50_000,
      storedBalanceMinor: 1_350_000,
      appliedFix: false,
    });
    expect(reconciled.derivedBalanceMinor).toBe(1_350_000);
    expect(reconciled.discrepancyMinor).toBe(0);
    expect(reconciled.isReconciled).toBe(true);

    const drifted = computeReconciliationBreakdown({
      accountId: 'acc-1',
      openingBalanceMinor: 1_000_000,
      transactionDeltaMinor: 500_000,
      transferInMinor: 0,
      transferOutMinor: 200_000,
      transferFeesMinor: 0,
      adjustmentDeltaMinor: 0,
      storedBalanceMinor: 1_250_000,
      appliedFix: false,
    });
    expect(drifted.derivedBalanceMinor).toBe(1_300_000);
    expect(drifted.discrepancyMinor).toBe(50_000);
    expect(drifted.isReconciled).toBe(false);
  });

  it('builds a 6-month balance trend working backward accurately from currentBalanceMinor', () => {
    const flows = new Map<string, MonthlyNetFlowEntry>([
      ['2026-04', { inflowMinor: 500_000, outflowMinor: 200_000, netDeltaMinor: 300_000 }],
      ['2026-03', { inflowMinor: 300_000, outflowMinor: 0, netDeltaMinor: 300_000 }],
    ]);

    const trend = buildMonthlyBalanceTrend({
      currentBalanceMinor: 1_500_000,
      monthlyFlows: flows,
      months: 6,
      now: new Date('2026-04-10T00:00:00.000Z'),
    });

    expect(trend).toHaveLength(6);
    const apr = trend[5];
    const mar = trend[4];
    const feb = trend[3];

    expect(apr.monthKey).toBe('2026-04');
    expect(apr.inflowMinor).toBe(500_000);
    expect(apr.outflowMinor).toBe(200_000);
    expect(apr.balanceMinor).toBe(1_500_000);

    // Apr net = +300_000, so Mar closing must be 1_500_000 - 300_000 = 1_200_000
    expect(mar.monthKey).toBe('2026-03');
    expect(mar.balanceMinor).toBe(1_200_000);
    expect(mar.inflowMinor).toBe(300_000);

    // Mar net = +300_000, so Feb closing must be 1_200_000 - 300_000 = 900_000
    expect(feb.monthKey).toBe('2026-02');
    expect(feb.balanceMinor).toBe(900_000);
  });
});

describe('Accounts Zod schemas', () => {
  it('requires creditLimit for credit_card accounts', () => {
    const invalid = createAccountSchema.safeParse({
      name: 'HDFC Millennia',
      type: 'credit_card',
      currency: 'INR',
      openingBalance: 0,
    });
    expect(invalid.success).toBe(false);

    const valid = createAccountSchema.safeParse({
      name: 'HDFC Millennia',
      type: 'credit_card',
      currency: 'INR',
      openingBalance: 0,
      creditLimit: 10_000_000,
      billingDay: 5,
      dueDay: 25,
    });
    expect(valid.success).toBe(true);
  });

  it('rejects transfers between identical accounts and non-integer amounts', () => {
    const sameAccount = transferAccountsSchema.safeParse({
      fromAccountId: '65f1a0000000000000000101',
      toAccountId: '65f1a0000000000000000101',
      amountMinor: 100_000,
      feeMinor: 0,
    });
    expect(sameAccount.success).toBe(false);

    const floatAmount = transferAccountsSchema.safeParse({
      fromAccountId: '65f1a0000000000000000101',
      toAccountId: '65f1a0000000000000000102',
      amountMinor: 100.5,
      feeMinor: 0,
    });
    expect(floatAmount.success).toBe(false);
  });

  it('validates balance adjustment reason length and reorder uniqueness', () => {
    const shortReason = adjustBalanceSchema.safeParse({
      newBalanceMinor: 500_000,
      reason: 'ok',
    });
    expect(shortReason.success).toBe(false);

    const dupIds = reorderAccountsSchema.safeParse({
      orderedIds: ['65f1a0000000000000000101', '65f1a0000000000000000101'],
    });
    expect(dupIds.success).toBe(false);
  });
});

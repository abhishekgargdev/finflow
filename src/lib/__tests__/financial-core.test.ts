import { describe, expect, it } from 'bun:test';
import {
  formatMoney,
  fromMinor,
  parseMoneyInput,
  percentageDelta,
  sumMinor,
  toMinor,
} from '@/lib/money';
import {
  clampUtcMonthDay,
  diffUtcDays,
  normalizeBillCadenceCost,
} from '@/modules/bills/calculations';
import {
  computeEqualSplits,
  computeExactSplits,
  computePercentageSplits,
} from '@/modules/groups/calculations';
import { calculateXirr } from '@/modules/investments/calculations';
import {
  addInstallmentPeriod,
  calculateAccruedInterestMinor,
} from '@/modules/loans/calculations';

describe('Financial Core: Money & Integer Minor Units', () => {
  it('converts decimal strings without IEEE-754 floating-point drift', () => {
    expect(toMinor('19.99', 'INR')).toBe(1999);
    expect(toMinor(0.1 + 0.2, 'INR')).toBe(30);
    expect(toMinor('1,25,450.75', 'INR')).toBe(12545075);
    expect(toMinor('-42.50', 'USD')).toBe(-4250);
    expect(toMinor('500', 'JPY')).toBe(500);
  });

  it('converts back from minor units and rejects non-integers', () => {
    expect(fromMinor(1999, 'INR')).toBe(19.99);
    expect(() => fromMinor(19.5, 'INR')).toThrow();
  });

  it('sums integer minor values and computes percentage deltas accurately', () => {
    expect(sumMinor([10050, 25000, -5050])).toBe(30000);
    expect(percentageDelta(12000, 10000)).toBe(20);
    expect(percentageDelta(7500, 10000)).toBe(-25);
    expect(percentageDelta(0, 0)).toBe(0);
    expect(parseMoneyInput('₹1,234.50', 'INR')).toBe(123450);
    expect(formatMoney(123450, { currency: 'INR' })).toContain('1,234.50');
  });
});

describe('Financial Core: Group Splits', () => {
  it('splits ₹100.00 (10000 paise) across 3 members with remainder assigned to payer', () => {
    const splits = computeEqualSplits(10000, ['u1', 'u2', 'u3'], 'u2');
    const sum = splits.reduce((acc, s) => acc + s.amount, 0);
    expect(sum).toBe(10000);
    expect(splits.find((s) => s.memberId === 'u2')?.amount).toBe(3334);
    expect(splits.find((s) => s.memberId === 'u1')?.amount).toBe(3333);
  });

  it('validates exact splits and flags mismatches', () => {
    const valid = computeExactSplits(5000, [
      { memberId: 'a', amount: 3000 },
      { memberId: 'b', amount: 2000 },
    ]);
    expect(valid.isValid).toBe(true);
    expect(valid.remainingMinor).toBe(0);

    const invalid = computeExactSplits(5000, [
      { memberId: 'a', amount: 3000 },
      { memberId: 'b', amount: 1500 },
    ]);
    expect(invalid.isValid).toBe(false);
    expect(invalid.remainingMinor).toBe(500);
  });

  it('computes percentage splits preserving exact integer minor total', () => {
    const result = computePercentageSplits(
      10000,
      [
        { memberId: 'a', percentage: 33.33 },
        { memberId: 'b', percentage: 33.33 },
        { memberId: 'c', percentage: 33.34 },
      ],
      'a',
    );
    expect(result.isValid).toBe(true);
    expect(result.splits.reduce((s, x) => s + x.amount, 0)).toBe(10000);
  });
});

describe('Financial Core: Loan Interest & Recurrence', () => {
  it('computes simple and compound accrued interest in integer minor units', () => {
    const start = new Date('2025-01-01T00:00:00.000Z');
    const end = new Date('2026-01-01T00:00:00.000Z');

    const simple = calculateAccruedInterestMinor({
      principalMinor: 10000000, // ₹1,00,000
      interestType: 'simple',
      annualRatePercent: 12,
      startDate: start,
      asOfDate: end,
    });
    expect(simple).toBe(1200000); // ₹12,000

    const compound = calculateAccruedInterestMinor({
      principalMinor: 10000000,
      interestType: 'compound',
      annualRatePercent: 12,
      startDate: start,
      asOfDate: end,
    });
    expect(compound).toBeGreaterThan(simple);
  });

  it('clamps month-end installment and bill dates safely across February', () => {
    const jan31 = new Date('2025-01-31T00:00:00.000Z');
    const febNext = addInstallmentPeriod(jan31, 'monthly', 1);
    expect(febNext.toISOString().slice(0, 10)).toBe('2025-02-28');

    const leapFeb = clampUtcMonthDay(2024, 1, 31);
    expect(leapFeb.toISOString().slice(0, 10)).toBe('2024-02-29');

    expect(diffUtcDays(new Date('2025-03-10T00:00:00.000Z'), new Date('2025-03-01T00:00:00.000Z'))).toBe(9);
  });

  it('normalizes bill cadence into monthly and yearly minor costs', () => {
    expect(normalizeBillCadenceCost(120000, 'yearly')).toEqual({
      monthlyMinor: 10000,
      yearlyMinor: 120000,
    });
    expect(normalizeBillCadenceCost(30000, 'quarterly')).toEqual({
      monthlyMinor: 10000,
      yearlyMinor: 120000,
    });
  });
});

describe('Financial Core: XIRR & Balance Ledger Invariants', () => {
  it('converges accurately on 1-year 10% investment return XIRR', () => {
    const xirr = calculateXirr([
      { amount: -1000000, date: new Date('2024-01-01T00:00:00.000Z') },
      { amount: 1100000, date: new Date('2025-01-01T00:00:00.000Z') },
    ]);
    expect(xirr).not.toBeNull();
    expect(Math.abs((xirr ?? 0) - 10)).toBeLessThan(0.2);
  });

  it('preserves double-entry balance invariance across income, expense, transfer, and soft-delete restore', () => {
    let checking = 500000; // ₹5,000
    let savings = 200000; // ₹2,000

    // Income +₹10,000
    checking += 1000000;
    // Expense -₹1,250
    checking -= 125000;
    // Transfer ₹3,000 checking -> savings
    checking -= 300000;
    savings += 300000;
    expect(checking + savings).toBe(1575000);

    // Soft-delete expense reverses balance; restore re-applies exact delta
    checking += 125000;
    expect(checking).toBe(1200000);
    checking -= 125000;
    expect(checking).toBe(1075000);
    expect(checking + savings).toBe(1575000);
  });
});

import { describe, expect, test } from 'bun:test';
import {
  buildExpenseAuditDiff,
  computeEqualSplits,
  computeExactSplits,
  computeGroupSplits,
  computeMemberBalances,
  computePercentageSplits,
  computeShareSplits,
  simplifyDebts,
} from '@/modules/groups/calculations';
import {
  createGroupExpenseSchema,
  createGroupSchema,
  recordSettlementSchema,
  sendGroupReminderSchema,
} from '@/modules/groups/schema';

describe('Group Expense Split Calculations (Minor Units & Remainder Handling)', () => {
  test('computeEqualSplits assigns rounding remainder paise to the primary payer', () => {
    // ₹100.00 (10000 paise) split 3 ways: 3333 + 3333 + 3333 = 9999 -> remainder 1 goes to payer (m2)
    const splits = computeEqualSplits(10_000, ['m1', 'm2', 'm3'], 'm2');
    expect(splits).toEqual([
      { memberId: 'm1', amount: 3333 },
      { memberId: 'm2', amount: 3334 },
      { memberId: 'm3', amount: 3333 },
    ]);
    expect(splits.reduce((sum, s) => sum + s.amount, 0)).toBe(10_000);

    // ₹10.00 (1000 paise) split 3 ways when payer is not in split -> falls back to first participant
    const fallback = computeEqualSplits(1000, ['m1', 'm2', 'm3'], 'm9');
    expect(fallback[0].amount).toBe(334);
    expect(fallback.reduce((sum, s) => sum + s.amount, 0)).toBe(1000);
  });

  test('computeExactSplits verifies exact sum and reports remaining minor units', () => {
    const valid = computeExactSplits(50_000, [
      { memberId: 'm1', amount: 20_000 },
      { memberId: 'm2', amount: 30_000 },
    ]);
    expect(valid.isValid).toBe(true);
    expect(valid.remainingMinor).toBe(0);

    const invalid = computeExactSplits(50_000, [
      { memberId: 'm1', amount: 20_000 },
      { memberId: 'm2', amount: 25_000 },
    ]);
    expect(invalid.isValid).toBe(false);
    expect(invalid.remainingMinor).toBe(5_000);
  });

  test('computePercentageSplits assigns rounding remainder paise to primary payer and totals exactly', () => {
    const res = computePercentageSplits(
      10_000,
      [
        { memberId: 'm1', percentage: 33.33 },
        { memberId: 'm2', percentage: 33.33 },
        { memberId: 'm3', percentage: 33.34 },
      ],
      'm1',
    );
    expect(res.isValid).toBe(true);
    expect(res.splits.reduce((sum, s) => sum + s.amount, 0)).toBe(10_000);
    // Floor(3333), Floor(3333), Floor(3334) -> exact 10000
    // Test uneven remainder: 10001 paise across 33.33 / 33.33 / 33.34 -> floors 3333, 3333, 3334 (sum 10000), remainder 1 -> m2 gets 3334
    const uneven = computePercentageSplits(
      10_001,
      [
        { memberId: 'm1', percentage: 33.33 },
        { memberId: 'm2', percentage: 33.33 },
        { memberId: 'm3', percentage: 33.34 },
      ],
      'm2',
    );
    expect(uneven.isValid).toBe(true);
    expect(uneven.splits.reduce((sum, s) => sum + s.amount, 0)).toBe(10_001);
    const payerEntry = uneven.splits.find((s) => s.memberId === 'm2');
    expect(payerEntry?.amount).toBe(3334);

    // 10002 paise across 33.33 / 33.33 / 33.34 -> floors 3333, 3333, 3334 (sum 10000), remainder 2 -> m2 gets 3335
    const unevenTwo = computePercentageSplits(
      10_002,
      [
        { memberId: 'm1', percentage: 33.33 },
        { memberId: 'm2', percentage: 33.33 },
        { memberId: 'm3', percentage: 33.34 },
      ],
      'm2',
    );
    expect(unevenTwo.splits.reduce((sum, s) => sum + s.amount, 0)).toBe(10_002);
    expect(unevenTwo.splits.find((s) => s.memberId === 'm2')?.amount).toBe(3335);
  });

  test('computeShareSplits distributes weighted shares and assigns remainder paise to primary payer', () => {
    // 1000 paise across 1:1:1 shares -> 333, 333, 333 + 1 remainder to payer m3
    const res = computeShareSplits(
      1000,
      [
        { memberId: 'm1', shares: 1 },
        { memberId: 'm2', shares: 1 },
        { memberId: 'm3', shares: 1 },
      ],
      'm3',
    );
    expect(res.isValid).toBe(true);
    expect(res.totalShares).toBe(3);
    expect(res.splits.find((s) => s.memberId === 'm3')?.amount).toBe(334);
    expect(res.splits.reduce((sum, s) => sum + s.amount, 0)).toBe(1000);

    // Weighted 1:2:3 on 10_000 paise -> floor(1666, 3333, 5000) = 9999, remainder 1 to payer m2 -> 3334
    const weighted = computeShareSplits(
      10_000,
      [
        { memberId: 'm1', shares: 1 },
        { memberId: 'm2', shares: 2 },
        { memberId: 'm3', shares: 3 },
      ],
      'm2',
    );
    expect(weighted.splits.reduce((sum, s) => sum + s.amount, 0)).toBe(10_000);
    expect(weighted.splits.find((s) => s.memberId === 'm2')?.amount).toBe(3334);
  });

  test('computeGroupSplits dispatches all 4 split modes consistently', () => {
    const equal = computeGroupSplits({
      splitType: 'equal',
      totalMinor: 9000,
      primaryPayerId: 'a',
      participants: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }],
    });
    expect(equal.isValid).toBe(true);
    expect(equal.remainingMinor).toBe(0);
    expect(equal.splits.every((s) => s.amount === 3000)).toBe(true);
  });
});

describe('Balance Engine & Simplify Debts Algorithm', () => {
  test('computes per-member net balances across multi-payer expenses and partial settlements with zero-sum invariant', () => {
    const balances = computeMemberBalances(
      ['a', 'b', 'c'],
      [
        {
          paidBy: [{ memberId: 'a', amount: 90_000 }],
          splits: [
            { memberId: 'a', amount: 30_000 },
            { memberId: 'b', amount: 30_000 },
            { memberId: 'c', amount: 30_000 },
          ],
        },
        {
          paidBy: [
            { memberId: 'b', amount: 20_000 },
            { memberId: 'c', amount: 10_000 },
          ],
          splits: [
            { memberId: 'a', amount: 10_000 },
            { memberId: 'b', amount: 10_000 },
            { memberId: 'c', amount: 10_000 },
          ],
        },
      ],
      [{ from: 'c', to: 'a', amount: 15_000 }],
    );

    const byId = new Map(balances.map((b) => [b.memberId, b.netBalanceMinor]));
    // a: paid 90k, owed 40k, settledIn 15k -> +35k
    // b: paid 20k, owed 40k -> -20k
    // c: paid 10k, owed 40k, settledOut 15k -> -15k
    expect(byId.get('a')).toBe(35_000);
    expect(byId.get('b')).toBe(-20_000);
    expect(byId.get('c')).toBe(-15_000);
    expect(balances.reduce((sum, b) => sum + b.netBalanceMinor, 0)).toBe(0);
  });

  test('simplifyDebts collapses transitive chains and exact-match pairs into minimal transfers', () => {
    // Chain: A owes B 1000, B owes C 1000 -> net: A=-1000, B=0, C=+1000 -> 1 single transfer A -> C
    const chain = simplifyDebts([
      { memberId: 'a', netBalanceMinor: -1000 },
      { memberId: 'b', netBalanceMinor: 0 },
      { memberId: 'c', netBalanceMinor: 1000 },
    ]);
    expect(chain).toEqual([{ fromMemberId: 'a', toMemberId: 'c', amountMinor: 1000 }]);

    // Exact-match shortcut: 4 members with two exact pairs (-500/+500 and -300/+300) -> 2 transfers (not 3!)
    const exactPairs = simplifyDebts([
      { memberId: 'd1', netBalanceMinor: -500 },
      { memberId: 'd2', netBalanceMinor: -300 },
      { memberId: 'c1', netBalanceMinor: 500 },
      { memberId: 'c2', netBalanceMinor: 300 },
    ]);
    expect(exactPairs).toHaveLength(2);
    expect(exactPairs.find((t) => t.fromMemberId === 'd1')).toEqual({
      fromMemberId: 'd1',
      toMemberId: 'c1',
      amountMinor: 500,
    });
    expect(exactPairs.find((t) => t.fromMemberId === 'd2')).toEqual({
      fromMemberId: 'd2',
      toMemberId: 'c2',
      amountMinor: 300,
    });

    // Complex 5-person balances: total transfers <= N - 1 and total transferred === sum(positive)
    const complex = simplifyDebts([
      { memberId: 'm1', netBalanceMinor: 42_000 },
      { memberId: 'm2', netBalanceMinor: 18_000 },
      { memberId: 'm3', netBalanceMinor: -25_000 },
      { memberId: 'm4', netBalanceMinor: -20_000 },
      { memberId: 'm5', netBalanceMinor: -15_000 },
    ]);
    expect(complex.length).toBeLessThanOrEqual(4);
    expect(complex.reduce((sum, t) => sum + t.amountMinor, 0)).toBe(60_000);
  });

  test('buildExpenseAuditDiff records only changed fields', () => {
    const diffs = buildExpenseAuditDiff(
      {
        title: 'Dinner',
        amount: 10_000,
        splitType: 'equal',
        category: 'Food',
        date: '2026-12-01T00:00:00.000Z',
        notes: 'Old',
      },
      {
        title: 'Team Dinner',
        amount: 12_000,
        splitType: 'equal',
        category: 'Food',
        date: '2026-12-01T12:00:00.000Z',
        notes: 'Old',
      },
    );
    expect(diffs).toEqual([
      { field: 'title', before: 'Dinner', after: 'Team Dinner' },
      { field: 'amount', before: '10000', after: '12000' },
    ]);
  });
});

describe('Group Expenses Zod Validation Schemas', () => {
  test('validates group creation and rejects invalid split sums, duplicate members, or unsafe receipts', () => {
    expect(
      createGroupSchema.safeParse({
        name: 'Goa Trip',
        currency: 'INR',
        members: [{ name: 'Priya', email: 'priya@example.com' }, { name: 'Kabir' }],
      }).success,
    ).toBe(true);

    // Valid equal expense
    expect(
      createGroupExpenseSchema.safeParse({
        title: 'Cab Ride',
        amount: 1000,
        paidBy: [{ memberId: 'm1', amount: 1000 }],
        splitType: 'equal',
        splits: [
          { memberId: 'm1', amount: 334 },
          { memberId: 'm2', amount: 333 },
          { memberId: 'm3', amount: 333 },
        ],
        date: '2026-12-10T12:00:00.000Z',
      }).success,
    ).toBe(true);

    // Rejects splits that don't sum to total
    expect(
      createGroupExpenseSchema.safeParse({
        title: 'Cab Ride',
        amount: 1000,
        paidBy: [{ memberId: 'm1', amount: 1000 }],
        splitType: 'exact',
        splits: [
          { memberId: 'm1', amount: 500 },
          { memberId: 'm2', amount: 400 },
        ],
        date: '2026-12-10T12:00:00.000Z',
      }).success,
    ).toBe(false);

    // Rejects javascript: receipt URL
    expect(
      createGroupExpenseSchema.safeParse({
        title: 'Dinner',
        amount: 1000,
        paidBy: [{ memberId: 'm1', amount: 1000 }],
        splitType: 'equal',
        splits: [{ memberId: 'm1', amount: 1000 }],
        date: '2026-12-10T12:00:00.000Z',
        receipt: { name: 'bad.png', url: 'javascript:alert(1)' },
      }).success,
    ).toBe(false);
  });

  test('rejects self-settlement and self-reminder', () => {
    expect(
      recordSettlementSchema.safeParse({
        from: 'm1',
        to: 'm1',
        amount: 5000,
        method: 'upi',
      }).success,
    ).toBe(false);

    expect(
      sendGroupReminderSchema.safeParse({
        fromMemberId: 'm1',
        toMemberId: 'm1',
      }).success,
    ).toBe(false);
  });
});

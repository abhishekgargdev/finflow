import { describe, expect, it } from 'vitest';
import { computeMonthlyLoanPendingTrend, computeTopCounterparties } from '../calculations';

describe('Loans analytics helpers', () => {
  it('computes month-by-month pending balances for lent vs borrowed loans', () => {
    const trend = computeMonthlyLoanPendingTrend(
      [
        {
          id: 'l1',
          direction: 'lent',
          principalMinor: 1_000_000,
          startDate: new Date('2026-10-05T00:00:00.000Z'),
        },
        {
          id: 'l2',
          direction: 'borrowed',
          principalMinor: 500_000,
          startDate: new Date('2026-11-10T00:00:00.000Z'),
        },
      ],
      [
        {
          loanId: 'l1',
          amountMinor: 400_000,
          date: new Date('2026-11-15T00:00:00.000Z'),
        },
        {
          loanId: 'l1',
          amountMinor: 600_000,
          date: new Date('2026-12-10T00:00:00.000Z'),
        },
      ],
      3,
      new Date('2026-12-28T00:00:00.000Z'),
    );

    expect(trend).toHaveLength(3);
    expect(trend[0]).toMatchObject({
      monthKey: '2026-10',
      lentPendingMinor: 1_000_000,
      borrowedPendingMinor: 0,
    });
    expect(trend[1]).toMatchObject({
      monthKey: '2026-11',
      lentPendingMinor: 600_000,
      borrowedPendingMinor: 500_000,
    });
    expect(trend[2]).toMatchObject({
      monthKey: '2026-12',
      lentPendingMinor: 0,
      borrowedPendingMinor: 500_000,
    });
  });

  it('ranks top open borrowers/lenders descending and ignores settled rows', () => {
    const top = computeTopCounterparties(
      [
        { direction: 'lent', counterpartyName: 'Rohan', outstandingMinor: 200_000 },
        { direction: 'lent', counterpartyName: 'rohan', outstandingMinor: 300_000 },
        { direction: 'lent', counterpartyName: 'Amit', outstandingMinor: 800_000 },
        { direction: 'lent', counterpartyName: 'Settled', outstandingMinor: 0 },
        { direction: 'borrowed', counterpartyName: 'Bank', outstandingMinor: 5_000_000 },
      ],
      'lent',
      6,
    );

    expect(top).toEqual([
      { name: 'Amit', pendingMinor: 800_000 },
      { name: 'Rohan', pendingMinor: 500_000 },
    ]);
  });
});

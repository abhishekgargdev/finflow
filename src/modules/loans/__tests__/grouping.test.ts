import { describe, expect, it } from 'vitest';
import { groupLoansByPerson } from '../grouping';
import type { LoanDTO } from '../schema';

function makeLoan(overrides: Partial<LoanDTO> & { id: string; name: string }): LoanDTO {
  return {
    id: overrides.id,
    direction: 'lent',
    counterparty: {
      name: overrides.name,
      phone: overrides.counterparty?.phone ?? null,
      email: overrides.counterparty?.email ?? null,
    },
    principal: overrides.principal ?? 100_000,
    currency: overrides.currency ?? 'INR',
    interestType: 'none',
    interestRate: 0,
    startDate: overrides.startDate ?? '2026-04-01T00:00:00.000Z',
    dueDate: overrides.dueDate ?? null,
    status: overrides.status ?? 'active',
    emi: null,
    notes: overrides.notes ?? '',
    attachments: [],
    notifyCounterpartyOnOverdue: false,
    accruedInterestMinor: 0,
    totalPayableMinor: overrides.totalPayableMinor ?? overrides.principal ?? 100_000,
    paidPrincipalMinor: overrides.paidPrincipalMinor ?? 0,
    paidInterestMinor: 0,
    totalPaidMinor: overrides.totalPaidMinor ?? 0,
    outstandingMinor: overrides.outstandingMinor ?? overrides.principal ?? 100_000,
    repaidPercent: overrides.repaidPercent ?? 0,
    daysOverdue: overrides.daysOverdue ?? 0,
    nextDueDate: overrides.nextDueDate ?? null,
    paymentCount: 0,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  };
}

describe('groupLoansByPerson', () => {
  it('merges same counterparty case- and whitespace-insensitively and sums totals accurately', () => {
    const groups = groupLoansByPerson([
      makeLoan({
        id: '1',
        name: 'Rohan Sharma',
        principal: 500_000,
        totalPaidMinor: 200_000,
        outstandingMinor: 300_000,
        status: 'partial',
        startDate: '2026-01-10T00:00:00.000Z',
        counterparty: { name: 'Rohan Sharma', phone: '9876543210', email: null },
      }),
      makeLoan({
        id: '2',
        name: '  rohan  sharma ',
        principal: 300_000,
        totalPaidMinor: 0,
        outstandingMinor: 300_000,
        status: 'overdue',
        daysOverdue: 12,
        startDate: '2026-03-01T00:00:00.000Z',
        nextDueDate: '2026-04-01T00:00:00.000Z',
        counterparty: { name: 'rohan sharma', phone: null, email: 'rohan@example.com' },
      }),
      makeLoan({
        id: '3',
        name: 'Priya Mehta',
        principal: 100_000,
        totalPaidMinor: 100_000,
        outstandingMinor: 0,
        status: 'closed',
      }),
    ]);

    expect(groups).toHaveLength(2);
    const rohan = groups[0];
    expect(rohan.loans).toHaveLength(2);
    expect(rohan.totalPrincipalMinor).toBe(800_000);
    expect(rohan.totalPaidMinor).toBe(200_000);
    expect(rohan.totalOutstandingMinor).toBe(600_000);
    expect(rohan.repaidPercent).toBe(25);
    expect(rohan.overallStatus).toBe('overdue');
    expect(rohan.maxDaysOverdue).toBe(12);
    expect(rohan.phone).toBe('9876543210');
    expect(rohan.email).toBe('rohan@example.com');
    expect(rohan.primaryOpenLoan?.id).toBe('2'); // Overdue prioritized first
    expect(rohan.earliestNextDueDate).toBe('2026-04-01T00:00:00.000Z');
  });

  it('keeps entries in different currencies in separate cards to prevent cross-currency math', () => {
    const groups = groupLoansByPerson([
      makeLoan({
        id: '1',
        name: 'Alex',
        currency: 'INR',
        principal: 500_000,
        outstandingMinor: 500_000,
      }),
      makeLoan({
        id: '2',
        name: 'Alex',
        currency: 'USD',
        principal: 10_000,
        outstandingMinor: 10_000,
      }),
    ]);

    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.currency).sort()).toEqual(['INR', 'USD']);
  });
});

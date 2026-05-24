import { describe, expect, test } from 'bun:test';
import {
  addInstallmentPeriod,
  aggregatePersonLedgers,
  buildWhatsAppReminderUrl,
  calculateAccruedInterestMinor,
  calculateEmiMinor,
  computeLoanMetrics,
  generateAmortizationSchedule,
  normalizeEmiToMonthlyMinor,
} from '@/modules/loans/calculations';
import {
  createLoanSchema,
  recordLoanPaymentSchema,
  sendLoanReminderSchema,
} from '@/modules/loans/schema';

describe('Loan Interest & EMI Pure Financial Calculations', () => {
  test('calculateAccruedInterestMinor handles none, simple, and compound interest accurately', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const oneYearLater = new Date('2027-01-01T00:00:00.000Z'); // 365 days

    expect(
      calculateAccruedInterestMinor({
        principalMinor: 10_000_000, // ₹1,00,000
        interestType: 'none',
        annualRatePercent: 12,
        startDate: start,
        asOfDate: oneYearLater,
      }),
    ).toBe(0);

    // Simple interest: 1,00,000 * 10% * 1 year = ₹10,000 (1,000,000 paise)
    expect(
      calculateAccruedInterestMinor({
        principalMinor: 10_000_000,
        interestType: 'simple',
        annualRatePercent: 10,
        startDate: start,
        asOfDate: oneYearLater,
      }),
    ).toBe(1_000_000);

    // Compound interest (monthly) > simple interest at same annual rate
    const compound = calculateAccruedInterestMinor({
      principalMinor: 10_000_000,
      interestType: 'compound',
      annualRatePercent: 12,
      startDate: start,
      asOfDate: oneYearLater,
    });
    // (1 + 0.01)^12 - 1 ≈ 12.6825% -> ~1,268,250 paise
    expect(compound).toBeGreaterThan(1_260_000);
    expect(compound).toBeLessThan(1_275_000);
  });

  test('calculateEmiMinor computes exact standard EMI and 0% installment cleanly', () => {
    // ₹1,00,000 (10,000,000 paise) at 12% p.a. for 12 months => EMI ≈ ₹8,884.88 (888,488 paise)
    const emi = calculateEmiMinor({
      principalMinor: 10_000_000,
      annualRatePercent: 12,
      totalInstallments: 12,
      frequency: 'monthly',
    });
    expect(emi).toBe(888_488);

    // 0% interest over 3 installments on 10,000 paise => ceil(10000 / 3) = 3334
    expect(
      calculateEmiMinor({
        principalMinor: 10_000,
        annualRatePercent: 0,
        totalInstallments: 3,
        frequency: 'monthly',
      }),
    ).toBe(3334);
  });

  test('generateAmortizationSchedule reaches exact 0 closing balance with principal conservation', () => {
    const start = new Date('2026-01-31T00:00:00.000Z');
    const schedule = generateAmortizationSchedule({
      principalMinor: 10_000_000,
      annualRatePercent: 12,
      totalInstallments: 12,
      frequency: 'monthly',
      startDate: start,
      totalPaidMinor: 1_800_000, // covers ~2 EMIs
      asOfDate: new Date('2026-04-15T00:00:00.000Z'),
    });

    expect(schedule.installments).toHaveLength(12);
    // Final balance must be strictly zero
    expect(schedule.installments[11].closingBalanceMinor).toBe(0);
    // Sum of all principal components must equal exact original principal
    const totalPrincipalRepaid = schedule.installments.reduce(
      (sum, row) => sum + row.principalComponentMinor,
      0,
    );
    expect(totalPrincipalRepaid).toBe(10_000_000);
    // Month-end clamping: Jan 31 + 1m = Feb 28, +2m = Mar 31, +3m = Apr 30
    expect(schedule.installments[0].dueDate.slice(0, 10)).toBe('2026-02-28');
    expect(schedule.installments[2].dueDate.slice(0, 10)).toBe('2026-04-30');
    // On Apr 15, installments 1 & 2 are paid and 3 (due Apr 30, with partial overflow) is partial
    expect(schedule.installments[0].status).toBe('paid');
    expect(schedule.installments[1].status).toBe('paid');
    expect(schedule.installments[2].status).toBe('partial');

    // On May 5, installment 3 (due Apr 30) becomes overdue
    const later = generateAmortizationSchedule({
      principalMinor: 10_000_000,
      annualRatePercent: 12,
      totalInstallments: 12,
      frequency: 'monthly',
      startDate: start,
      totalPaidMinor: 1_800_000,
      asOfDate: new Date('2026-05-05T00:00:00.000Z'),
    });
    expect(later.installments[2].status).toBe('overdue');
  });

  test('addInstallmentPeriod handles weekly, biweekly, monthly clamp, and quarterly steps', () => {
    const start = new Date('2026-01-31T00:00:00.000Z');
    expect(addInstallmentPeriod(start, 'weekly', 2).toISOString().slice(0, 10)).toBe('2026-02-14');
    expect(addInstallmentPeriod(start, 'biweekly', 1).toISOString().slice(0, 10)).toBe('2026-02-14');
    expect(addInstallmentPeriod(start, 'quarterly', 1).toISOString().slice(0, 10)).toBe('2026-04-30');
    expect(normalizeEmiToMonthlyMinor(10_000, 'quarterly')).toBe(3333);
  });
});

describe('Loan Metrics, Per-Person Ledger & WhatsApp Link', () => {
  test('computeLoanMetrics derives active, partial, overdue, and closed states accurately', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const due = new Date('2026-06-01T00:00:00.000Z');

    const partial = computeLoanMetrics(
      {
        principal: 100_000,
        interestType: 'none',
        interestRate: 0,
        startDate: start,
        dueDate: due,
        status: 'active',
        emi: null,
      },
      [{ amount: 40_000, type: 'principal', date: new Date('2026-02-01T00:00:00.000Z') }],
      new Date('2026-03-01T00:00:00.000Z'),
    );
    expect(partial.derivedStatus).toBe('partial');
    expect(partial.outstandingMinor).toBe(60_000);
    expect(partial.repaidPercent).toBe(40);

    const overdue = computeLoanMetrics(
      {
        principal: 100_000,
        interestType: 'none',
        interestRate: 0,
        startDate: start,
        dueDate: due,
        status: 'active',
        emi: null,
      },
      [],
      new Date('2026-06-11T00:00:00.000Z'),
    );
    expect(overdue.derivedStatus).toBe('overdue');
    expect(overdue.daysOverdue).toBe(10);

    const closed = computeLoanMetrics(
      {
        principal: 100_000,
        interestType: 'none',
        interestRate: 0,
        startDate: start,
        dueDate: due,
        status: 'active',
        emi: null,
      },
      [{ amount: 100_000, type: 'full', date: new Date('2026-05-01T00:00:00.000Z') }],
      new Date('2026-06-11T00:00:00.000Z'),
    );
    expect(closed.derivedStatus).toBe('closed');
    expect(closed.outstandingMinor).toBe(0);
    expect(closed.repaidPercent).toBe(100);
  });

  test('aggregatePersonLedgers merges lent and borrowed loans per normalized person name', () => {
    const ledger = aggregatePersonLedgers([
      {
        counterparty: { name: 'Rohan Verma', phone: '+91 9876543210', email: null },
        direction: 'lent',
        principal: 500_000,
        outstandingMinor: 300_000,
        status: 'partial',
        currency: 'INR',
      },
      {
        counterparty: { name: '  rohan  verma ', phone: null, email: 'rohan@example.com' },
        direction: 'borrowed',
        principal: 100_000,
        outstandingMinor: 100_000,
        status: 'overdue',
        currency: 'INR',
      },
    ]);

    expect(ledger).toHaveLength(1);
    expect(ledger[0].totalLentMinor).toBe(500_000);
    expect(ledger[0].totalBorrowedMinor).toBe(100_000);
    expect(ledger[0].netBalanceMinor).toBe(200_000);
    expect(ledger[0].overdueCount).toBe(1);
    expect(ledger[0].phone).toBe('+91 9876543210');
    expect(ledger[0].email).toBe('rohan@example.com');
  });

  test('buildWhatsAppReminderUrl sanitizes phone digits and URL-encodes message safely', () => {
    const url = buildWhatsAppReminderUrl({
      phone: '+91 (98765) 43210',
      counterpartyName: 'Rohan',
      direction: 'lent',
      formattedOutstanding: '₹1,500.00',
      dueDateLabel: '2026-12-20',
    });
    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('₹1,500.00');
  });
});

describe('Loans Zod Validation Schemas', () => {
  test('validates createLoanSchema and rejects dueDate < startDate, non-integer principal, or unsafe attachments', () => {
    expect(
      createLoanSchema.safeParse({
        direction: 'lent',
        counterparty: { name: 'Aarav', email: 'aarav@example.com' },
        principal: 500_000,
        interestType: 'simple',
        interestRate: 6.5,
        startDate: '2026-01-01',
        dueDate: '2026-12-01',
      }).success,
    ).toBe(true);

    // Rejects dueDate before startDate
    expect(
      createLoanSchema.safeParse({
        direction: 'lent',
        counterparty: { name: 'Aarav' },
        principal: 500_000,
        startDate: '2026-06-01',
        dueDate: '2026-05-01',
      }).success,
    ).toBe(false);

    // Rejects floating-point principal
    expect(
      createLoanSchema.safeParse({
        direction: 'borrowed',
        counterparty: { name: 'Bank' },
        principal: 100.5,
        startDate: '2026-01-01',
      }).success,
    ).toBe(false);

    // Rejects javascript: attachment URL
    expect(
      createLoanSchema.safeParse({
        direction: 'borrowed',
        counterparty: { name: 'Bank' },
        principal: 100_000,
        startDate: '2026-01-01',
        attachments: [{ name: 'doc.pdf', url: 'javascript:alert(1)' }],
      }).success,
    ).toBe(false);
  });

  test('recordLoanPaymentSchema requires accountId when syncTransaction is true', () => {
    expect(
      recordLoanPaymentSchema.safeParse({
        amount: 50_000,
        type: 'principal',
        syncTransaction: true,
        accountId: null,
      }).success,
    ).toBe(false);

    expect(
      recordLoanPaymentSchema.safeParse({
        amount: 50_000,
        type: 'principal',
        syncTransaction: true,
        accountId: '507f1f77bcf86cd799439011',
      }).success,
    ).toBe(true);

    expect(sendLoanReminderSchema.safeParse({ notifyCounterparty: true }).success).toBe(true);
  });
});

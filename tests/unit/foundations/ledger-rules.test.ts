import { describe, expect, it } from 'vitest';
import {
  LEDGER_RULES,
  TRANSACTION_KINDS,
  countsAsExpense,
  countsAsIncome,
  getLedgerRule,
  isReportableIn,
  summarizeLedgerTransactions,
} from '@/constants/ledger';
import { aggregateDashboardLedgerTotals } from '@/modules/dashboard/calculations';
import { summarizeReportLedgerEntries } from '@/modules/reports/calculations';

describe('Ledger Semantics & Accounting Rules', () => {
  it('defines declarative rules for all 15 transaction kinds', () => {
    expect(TRANSACTION_KINDS).toHaveLength(15);
    for (const kind of TRANSACTION_KINDS) {
      const rule = getLedgerRule(kind);
      expect(rule.kind).toBe(kind);
      expect(LEDGER_RULES[kind]).toBeDefined();
      expect(typeof rule.countsAsIncome).toBe('boolean');
      expect(typeof rule.countsAsExpense).toBe('boolean');
      // A transaction can never count as both income and expense simultaneously
      expect(rule.countsAsIncome && rule.countsAsExpense).toBe(false);
    }
  });

  it('never counts transfer, card_payment, or principal loan/investment flows as income or expenses', () => {
    const neutralKinds = [
      'transfer',
      'card_payment',
      'loan_given',
      'loan_received',
      'loan_repayment_principal',
      'investment_buy',
      'investment_sell',
      'settlement',
      'adjustment',
    ] as const;

    for (const kind of neutralKinds) {
      expect(countsAsIncome(kind)).toBe(false);
      expect(countsAsExpense(kind)).toBe(false);
    }

    expect(isReportableIn('transfer', 'transfer')).toBe(true);
    expect(isReportableIn('card_payment', 'transfer')).toBe(true);
    expect(isReportableIn('investment_buy', 'investment')).toBe(true);
    expect(isReportableIn('loan_given', 'debt')).toBe(true);
  });

  it('counts income, dividend, and interest as income and expense, fee, and loan_repayment_interest as expenses', () => {
    expect(countsAsIncome('income')).toBe(true);
    expect(countsAsIncome('dividend')).toBe(true);
    expect(countsAsIncome('interest')).toBe(true);

    expect(countsAsExpense('expense')).toBe(true);
    expect(countsAsExpense('fee')).toBe(true);
    expect(countsAsExpense('loan_repayment_interest')).toBe(true);
  });

  it('excludes transfers and credit-card bill payments from income/expense totals in dashboard and report summaries', () => {
    const entries = [
      { kind: 'income', amountMinor: 100_000_00 }, // ₹1,00,000 salary
      { kind: 'dividend', amountMinor: 2_500_00 }, // ₹2,500 dividend
      { kind: 'interest', amountMinor: 500_00 }, // ₹500 interest
      { kind: 'expense', amountMinor: 25_000_00 }, // ₹25,000 living expense
      { kind: 'fee', amountMinor: 200_00 }, // ₹200 bank fee
      { kind: 'loan_repayment_interest', amountMinor: 1_800_00 }, // ₹1,800 loan interest
      { kind: 'transfer', amountMinor: 50_000_00 }, // ₹50,000 internal bank transfer (excluded from P&L)
      { kind: 'card_payment', amountMinor: 35_000_00 }, // ₹35,000 credit card payment (excluded from P&L)
      { kind: 'loan_repayment_principal', amountMinor: 15_000_00 }, // ₹15,000 loan principal (debt bucket)
      { kind: 'investment_buy', amountMinor: 20_000_00 }, // ₹20,000 mutual fund SIP (investment bucket)
    ];

    const summary = summarizeLedgerTransactions(entries);
    expect(summary.incomeMinor).toBe(103_000_00);
    expect(summary.expenseMinor).toBe(27_000_00);
    expect(summary.transferMinor).toBe(85_000_00);
    expect(summary.investmentFlowMinor).toBe(20_000_00);
    expect(summary.debtFlowMinor).toBe(15_000_00);
    expect(summary.netSavingsMinor).toBe(76_000_00);

    // Dashboard & Reports calculators must produce identical rule-enforced totals
    expect(aggregateDashboardLedgerTotals(entries)).toEqual(summary);
    expect(summarizeReportLedgerEntries(entries)).toEqual(summary);
  });
});

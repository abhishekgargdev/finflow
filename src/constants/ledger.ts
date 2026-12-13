export const TRANSACTION_KINDS = [
  'income',
  'expense',
  'transfer',
  'card_payment',
  'loan_given',
  'loan_received',
  'loan_repayment_principal',
  'loan_repayment_interest',
  'investment_buy',
  'investment_sell',
  'dividend',
  'interest',
  'settlement',
  'fee',
  'adjustment',
] as const;

export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

export type LedgerReportBucket =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'debt'
  | 'investment'
  | 'adjustment';

export interface LedgerRule {
  kind: TransactionKind;
  countsAsIncome: boolean;
  countsAsExpense: boolean;
  cashflowDirection: 'inflow' | 'outflow' | 'neutral';
  affectsAccountBalance: boolean;
  affectsNetWorth: boolean;
  reportBucket: LedgerReportBucket;
  description: string;
}

/**
 * Declarative double-entry-aligned accounting rules across all 15 FinFlow transaction kinds.
 * Transfers and credit-card payments move funds between owned accounts and NEVER inflate
 * personal income or expense totals.
 */
export const LEDGER_RULES: Readonly<Record<TransactionKind, LedgerRule>> = {
  income: {
    kind: 'income',
    countsAsIncome: true,
    countsAsExpense: false,
    cashflowDirection: 'inflow',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'income',
    description: 'Salary, freelance payout, refund, or recurring earning',
  },
  expense: {
    kind: 'expense',
    countsAsIncome: false,
    countsAsExpense: true,
    cashflowDirection: 'outflow',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'expense',
    description: 'Consumption spend or bill payment reducing net worth',
  },
  transfer: {
    kind: 'transfer',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'neutral',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'transfer',
    description: 'Internal movement between two owned cash, bank, or wallet accounts',
  },
  card_payment: {
    kind: 'card_payment',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'neutral',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'transfer',
    description: 'Settlement of a credit card balance from a bank or cash account',
  },
  loan_given: {
    kind: 'loan_given',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'outflow',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'debt',
    description: 'Principal lent to another person (creates a receivable asset)',
  },
  loan_received: {
    kind: 'loan_received',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'inflow',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'debt',
    description: 'Principal borrowed from a lender (creates a liability)',
  },
  loan_repayment_principal: {
    kind: 'loan_repayment_principal',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'neutral',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'debt',
    description: 'Principal repayment of a receivable or payable loan',
  },
  loan_repayment_interest: {
    kind: 'loan_repayment_interest',
    countsAsIncome: false,
    countsAsExpense: true,
    cashflowDirection: 'outflow',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'expense',
    description: 'Interest portion of a loan repayment treated as financing expense',
  },
  investment_buy: {
    kind: 'investment_buy',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'outflow',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'investment',
    description: 'Capital allocation from cash into an investment holding',
  },
  investment_sell: {
    kind: 'investment_sell',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'inflow',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'investment',
    description: 'Liquidation of an investment holding back into cash',
  },
  dividend: {
    kind: 'dividend',
    countsAsIncome: true,
    countsAsExpense: false,
    cashflowDirection: 'inflow',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'income',
    description: 'Cash dividend payout credited from a security or fund',
  },
  interest: {
    kind: 'interest',
    countsAsIncome: true,
    countsAsExpense: false,
    cashflowDirection: 'inflow',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'income',
    description: 'Savings, fixed-deposit, or bond interest earned',
  },
  settlement: {
    kind: 'settlement',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'neutral',
    affectsAccountBalance: true,
    affectsNetWorth: false,
    reportBucket: 'transfer',
    description: 'Shared-group split reimbursement settling an existing balance',
  },
  fee: {
    kind: 'fee',
    countsAsIncome: false,
    countsAsExpense: true,
    cashflowDirection: 'outflow',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'expense',
    description: 'Bank, brokerage, FX markup, or late-payment fee',
  },
  adjustment: {
    kind: 'adjustment',
    countsAsIncome: false,
    countsAsExpense: false,
    cashflowDirection: 'neutral',
    affectsAccountBalance: true,
    affectsNetWorth: true,
    reportBucket: 'adjustment',
    description: 'Manual reconciliation adjustment aligning ledger balance to statement',
  },
};

export function getLedgerRule(kind: string): LedgerRule {
  if ((TRANSACTION_KINDS as readonly string[]).includes(kind)) {
    return LEDGER_RULES[kind as TransactionKind];
  }
  return LEDGER_RULES.expense;
}

export function countsAsIncome(kind: string): boolean {
  return getLedgerRule(kind).countsAsIncome;
}

export function countsAsExpense(kind: string): boolean {
  return getLedgerRule(kind).countsAsExpense;
}

export function isReportableIn(kind: string, bucket: LedgerReportBucket): boolean {
  return getLedgerRule(kind).reportBucket === bucket;
}

export interface LedgerEntryInput {
  kind: TransactionKind | string;
  amountMinor: number;
}

export interface LedgerSummaryTotals {
  incomeMinor: number;
  expenseMinor: number;
  transferMinor: number;
  investmentFlowMinor: number;
  debtFlowMinor: number;
  netSavingsMinor: number;
  savingsRatePct: number;
}

/**
 * Pure aggregator summarizing integer minor-unit ledger entries strictly according
 * to LEDGER_RULES (excluding transfers, card payments, and principal allocations from P&L).
 */
export function summarizeLedgerTransactions(
  entries: readonly LedgerEntryInput[],
): LedgerSummaryTotals {
  let incomeMinor = 0;
  let expenseMinor = 0;
  let transferMinor = 0;
  let investmentFlowMinor = 0;
  let debtFlowMinor = 0;

  for (const entry of entries) {
    const absMinor = Math.max(0, Math.round(Math.abs(entry.amountMinor)));
    const rule = getLedgerRule(entry.kind);

    if (rule.countsAsIncome) {
      incomeMinor += absMinor;
    } else if (rule.countsAsExpense) {
      expenseMinor += absMinor;
    } else if (rule.reportBucket === 'transfer') {
      transferMinor += absMinor;
    } else if (rule.reportBucket === 'investment') {
      investmentFlowMinor += absMinor;
    } else if (rule.reportBucket === 'debt') {
      debtFlowMinor += absMinor;
    }
  }

  const netSavingsMinor = incomeMinor - expenseMinor;
  const savingsRatePct =
    incomeMinor > 0 ? Number(((netSavingsMinor / incomeMinor) * 100).toFixed(2)) : 0;

  return {
    incomeMinor,
    expenseMinor,
    transferMinor,
    investmentFlowMinor,
    debtFlowMinor,
    netSavingsMinor,
    savingsRatePct,
  };
}

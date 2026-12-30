import { describe, expect, it } from 'vitest';
import { computeBalanceReconciliationPlan, parseSheetAccountBalances } from '../balance-reconcile';
import { syncGoogleSheetsSchema } from '../schema';

describe('Google Sheets balance parser', () => {
  it('parses standard FinFlow Accounts tab rows and skips totals/blank rows', () => {
    const values = [
      [
        'Account Name',
        'Account Type',
        'Currency',
        'Opening Balance',
        'Current Balance',
        'Bank / Institution',
        'Last 4 Digits',
        'Credit Limit',
      ],
      ['HDFC Savings', 'savings', 'INR', '₹1,00,000.00', '₹1,25,500.50', 'HDFC Bank', '4821', ''],
      ['ICICI Card', 'Credit Card', 'INR', 0, -14500.25, 'ICICI Bank', '9012', 200000],
      ['TOTAL', '', '', '', '₹1,11,000.25', '', '', ''],
      [],
    ];

    const parsed = parseSheetAccountBalances(values, 'INR');
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
      name: 'HDFC Savings',
      normalizedName: 'hdfc savings',
      type: 'savings',
      currency: 'INR',
      openingBalanceMinor: 10_000_000,
      currentBalanceMinor: 12_550_050,
      bankName: 'HDFC Bank',
      last4: '4821',
      creditLimitMinor: null,
    });
    expect(parsed[1].type).toBe('credit_card');
    expect(parsed[1].currentBalanceMinor).toBe(-1_450_025);
    expect(parsed[1].creditLimitMinor).toBe(20_000_000);
  });

  it('parses dynamic template Bank Accounts tab layout cleanly', () => {
    const values = [
      [
        'Bank Name',
        'Account Name',
        'Account Type',
        'Last 4 Digits',
        'Current Balance',
        'Opening Balance',
      ],
      ['Axis Bank', 'Primary Checking', 'Checking', '1234', '45,000.00', '40,000.00'],
    ];

    const parsed = parseSheetAccountBalances(values, 'INR');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe('Primary Checking');
    expect(parsed[0].bankName).toBe('Axis Bank');
    expect(parsed[0].type).toBe('bank');
    expect(parsed[0].currentBalanceMinor).toBe(4_500_000);
    expect(parsed[0].openingBalanceMinor).toBe(4_000_000);
  });
});

describe('Google Sheets balance reconciliation planner', () => {
  it('plans add_income when sheet balance is higher, add_expense when lower, and reports matched accounts', () => {
    const sheetBalances = parseSheetAccountBalances(
      [
        ['Account Name', 'Account Type', 'Currency', 'Opening Balance', 'Current Balance'],
        ['HDFC Savings', 'savings', 'INR', 100000, 125000], // +5000 higher than FinFlow (120000)
        ['Cash Wallet', 'cash', 'INR', 5000, 3200], // -1800 lower than FinFlow (5000)
        ['SBI Account', 'bank', 'INR', 20000, 20000], // matched
        ['New Kotak', 'savings', 'INR', 10000, 12500], // brand new account in sheet
      ],
      'INR',
    );

    const plan = computeBalanceReconciliationPlan({
      accounts: [
        {
          id: 'a1',
          name: 'HDFC Savings',
          type: 'savings',
          currency: 'INR',
          openingBalanceMinor: 10_000_000,
          currentBalanceMinor: 12_000_000,
        },
        {
          id: 'a2',
          name: 'Cash Wallet',
          type: 'cash',
          currency: 'INR',
          openingBalanceMinor: 500_000,
          currentBalanceMinor: 500_000,
        },
        {
          id: 'a3',
          name: 'SBI Account',
          type: 'bank',
          currency: 'INR',
          openingBalanceMinor: 2_000_000,
          currentBalanceMinor: 2_000_000,
        },
      ],
      ledgerNetByAccountId: new Map([
        ['a1', 2_000_000], // 100k + 20k = 120k
        ['a2', 0],
        ['a3', 0],
      ]),
      sheetBalances,
    });

    expect(plan.matchedCount).toBe(1);
    expect(plan.mismatchCount).toBe(2);
    expect(plan.adjustmentsPlanned).toBe(2);
    expect(plan.totalAdjustedIncomeMinor).toBe(500_000);
    expect(plan.totalAdjustedExpenseMinor).toBe(180_000);
    expect(plan.newAccountsFromSheet).toHaveLength(1);
    expect(plan.newAccountsFromSheet[0].name).toBe('New Kotak');

    const hdfc = plan.items.find((i) => i.accountId === 'a1')!;
    expect(hdfc.action).toBe('add_income');
    expect(hdfc.source).toBe('sheet_mismatch');
    expect(hdfc.transactionDeltaMinor).toBe(500_000);
    expect(hdfc.accountBalanceDeltaMinor).toBe(500_000);

    const cash = plan.items.find((i) => i.accountId === 'a2')!;
    expect(cash.action).toBe('add_expense');
    expect(cash.source).toBe('sheet_mismatch');
    expect(cash.transactionDeltaMinor).toBe(-180_000);
    expect(cash.accountBalanceDeltaMinor).toBe(-180_000);

    // Re-running after applying adjustments is strictly idempotent (0 adjustments)
    const secondPlan = computeBalanceReconciliationPlan({
      accounts: [
        {
          id: 'a1',
          name: 'HDFC Savings',
          type: 'savings',
          currency: 'INR',
          openingBalanceMinor: 10_000_000,
          currentBalanceMinor: 12_500_000,
        },
        {
          id: 'a2',
          name: 'Cash Wallet',
          type: 'cash',
          currency: 'INR',
          openingBalanceMinor: 500_000,
          currentBalanceMinor: 320_000,
        },
        {
          id: 'a3',
          name: 'SBI Account',
          type: 'bank',
          currency: 'INR',
          openingBalanceMinor: 2_000_000,
          currentBalanceMinor: 2_000_000,
        },
      ],
      ledgerNetByAccountId: new Map([
        ['a1', 2_500_000],
        ['a2', -180_000],
        ['a3', 0],
      ]),
      sheetBalances: sheetBalances.filter((s) => s.normalizedName !== 'new kotak'),
    });

    expect(secondPlan.adjustmentsPlanned).toBe(0);
    expect(secondPlan.mismatchCount).toBe(0);
    expect(secondPlan.matchedCount).toBe(3);
  });

  it('reconciles internal ledger drift when no Google Sheet balance exists yet', () => {
    const plan = computeBalanceReconciliationPlan({
      accounts: [
        {
          id: 'a1',
          name: 'Primary Bank',
          type: 'bank',
          currency: 'INR',
          openingBalanceMinor: 5_000_000,
          currentBalanceMinor: 4_800_000, // 2,000 lower than ledger sum (5,000,000)
        },
      ],
      ledgerNetByAccountId: new Map([['a1', 0]]),
      sheetBalances: [],
    });

    expect(plan.mismatchCount).toBe(1);
    expect(plan.items[0].source).toBe('ledger_drift');
    expect(plan.items[0].action).toBe('add_expense');
    expect(plan.items[0].transactionDeltaMinor).toBe(-200_000);
    expect(plan.items[0].accountBalanceDeltaMinor).toBe(0);
  });

  it('validates reconcileBalances and confirmedAccountBalances in syncGoogleSheetsSchema', () => {
    expect(syncGoogleSheetsSchema.safeParse({ reconcileBalances: true }).success).toBe(true);
    expect(syncGoogleSheetsSchema.safeParse({ reconcileBalances: false }).success).toBe(true);
    expect(syncGoogleSheetsSchema.safeParse({}).success).toBe(true);
    expect(
      syncGoogleSheetsSchema.safeParse({
        confirmedAccountBalances: [
          { accountId: 'acc_1', actualBalance: 125500.5 },
          { accountId: 'acc_2', actualBalance: -3200 },
        ],
      }).success,
    ).toBe(true);
    expect(
      syncGoogleSheetsSchema.safeParse({
        confirmedAccountBalances: [{ accountId: '', actualBalance: 100 }],
      }).success,
    ).toBe(false);
  });

  it('prioritizes explicit user-confirmed balances over sheet and FinFlow balances', () => {
    const sheetBalances = parseSheetAccountBalances(
      [
        ['Account Name', 'Account Type', 'Currency', 'Opening Balance', 'Current Balance'],
        ['HDFC Savings', 'savings', 'INR', 100000, 120000],
        ['Cash Wallet', 'cash', 'INR', 5000, 4000],
        ['ICICI Card', 'credit_card', 'INR', 0, -2000],
      ],
      'INR',
    );

    const plan = computeBalanceReconciliationPlan({
      accounts: [
        {
          id: 'a1',
          name: 'HDFC Savings',
          type: 'savings',
          currency: 'INR',
          openingBalanceMinor: 10_000_000,
          currentBalanceMinor: 12_000_000,
        },
        {
          id: 'a2',
          name: 'Cash Wallet',
          type: 'cash',
          currency: 'INR',
          openingBalanceMinor: 500_000,
          currentBalanceMinor: 500_000,
        },
        {
          id: 'a3',
          name: 'ICICI Card',
          type: 'credit_card',
          currency: 'INR',
          openingBalanceMinor: 0,
          currentBalanceMinor: -200_000,
        },
      ],
      ledgerNetByAccountId: new Map([
        ['a1', 2_000_000],
        ['a2', 0],
        ['a3', -200_000],
      ]),
      sheetBalances,
      confirmedBalanceByAccountId: new Map([
        ['a1', 12_350_000], // +3,500 above ledger -> Income
        ['a2', 420_000], // -800 below ledger -> Expense
        ['a3', -200_000], // exact match -> none
      ]),
    });

    const hdfc = plan.items.find((i) => i.accountId === 'a1')!;
    expect(hdfc.source).toBe('user_confirmed');
    expect(hdfc.action).toBe('add_income');
    expect(hdfc.transactionDeltaMinor).toBe(350_000);
    expect(hdfc.targetBalanceMinor).toBe(12_350_000);

    const cash = plan.items.find((i) => i.accountId === 'a2')!;
    expect(cash.source).toBe('user_confirmed');
    expect(cash.action).toBe('add_expense');
    expect(cash.transactionDeltaMinor).toBe(-80_000);
    expect(cash.targetBalanceMinor).toBe(420_000);

    const card = plan.items.find((i) => i.accountId === 'a3')!;
    expect(card.source).toBe('matched');
    expect(card.action).toBe('none');
    expect(card.transactionDeltaMinor).toBe(0);

    expect(plan.matchedCount).toBe(1);
    expect(plan.mismatchCount).toBe(2);
    expect(plan.adjustmentsPlanned).toBe(2);
    expect(plan.totalAdjustedIncomeMinor).toBe(350_000);
    expect(plan.totalAdjustedExpenseMinor).toBe(80_000);
  });
});

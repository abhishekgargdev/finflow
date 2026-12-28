import { describe, expect, it } from 'vitest';
import { analyzeImportRowsDeterministic } from '../ai-advisor';
import { normalizeFlexibleJsonToBackupEnvelope, parseUploadedJson } from '../json';
import {
  autoMapColumns,
  buildDuplicateKey,
  normalizeAccountType,
  normalizeAssetType,
  normalizeCategoryType,
  normalizeIncomeStatus,
  normalizeLoanDirection,
  normalizeLoanStatus,
  normalizePaymentMethod,
  parseCurrencyOrDefault,
  parseFlexibleDate,
  parseMoneyToMinor,
  validateImportRows,
} from '../mapper';
import { jsonBackupEnvelopeSchema } from '../schema';

describe('JSON import parser (single-module & multi-module)', () => {
  it('parses a plain JSON array in major units and auto-maps columns', () => {
    const payload = [
      {
        date: '2026-05-01',
        merchant: 'Swiggy',
        amount: 450.5,
        account: 'HDFC Savings',
        category: 'Food & Dining',
        paymentMethod: 'GPay',
      },
    ];
    const parsed = parseUploadedJson(
      Buffer.from(JSON.stringify(payload), 'utf-8'),
      'expenses.json',
      'expenses',
    );
    expect(parsed.fileType).toBe('json');
    expect(parsed.isMultiModule).toBe(false);
    expect(parsed.unitMode).toBe('major');
    expect(parsed.totalRows).toBe(1);
    expect(parsed.rows[0].cells.amount).toBe('450.5');
    expect(parsed.suggestedMapping.merchant).toBe('merchant');
    expect(parsed.suggestedMapping.paymentMethod).toBe('paymentMethod');
  });

  it('parses a legacy minor-unit FinFlow full backup and converts amounts to major units for the wizard', () => {
    const backup = {
      schemaVersion: '1.0.0',
      app: 'FinFlow',
      exportedAt: '2026-06-01T00:00:00.000Z',
      currency: 'INR',
      data: {
        accounts: [{ id: 'a1', name: 'HDFC', type: 'bank', openingBalance: 1500000 }],
        expenses: [
          {
            id: 'e1',
            date: '2026-05-15T00:00:00.000Z',
            merchant: 'Uber',
            amount: 24950,
            currency: 'INR',
            tags: ['commute', 'work'],
          },
        ],
        loans: [
          {
            id: 'l1',
            direction: 'lent',
            counterparty: { name: 'Rohan', email: 'rohan@example.com', phone: '9999999999' },
            principal: 500000,
            startDate: '2026-04-01T00:00:00.000Z',
          },
        ],
      },
    };

    const parsed = parseUploadedJson(
      Buffer.from(JSON.stringify(backup), 'utf-8'),
      'finflow-full-backup.json',
      'expenses',
    );
    expect(parsed.isMultiModule).toBe(true);
    expect(parsed.unitMode).toBe('minor');
    expect(parsed.sheets).toEqual(expect.arrayContaining(['accounts', 'expenses', 'loans']));
    expect(parsed.rows[0].cells.amount).toBe('249.5');
    expect(parsed.rows[0].cells.tags).toBe('commute, work');
    expect(parsed.rows[0].cells.date).toBe('2026-05-15');

    // Switch module to loans -> counterparty flattened & principal converted
    const loanParsed = parseUploadedJson(
      Buffer.from(JSON.stringify(backup), 'utf-8'),
      'finflow-full-backup.json',
      'expenses',
      'loans',
    );
    expect(loanParsed.targetType).toBe('loans');
    expect(loanParsed.rows[0].cells.counterpartyName).toBe('Rohan');
    expect(loanParsed.rows[0].cells.counterpartyEmail).toBe('rohan@example.com');
    expect(loanParsed.rows[0].cells.principal).toBe('5000');

    // Backup envelope preserves minor unitMode for lossless restore
    const normalized = normalizeFlexibleJsonToBackupEnvelope(backup);
    expect(normalized.unitMode).toBe('minor');
    expect(jsonBackupEnvelopeSchema.safeParse(normalized.envelope).success).toBe(true);
  });

  it('normalizes a FinFlow single-module portable JSON export with major unitMode', () => {
    const singleExport = {
      schemaVersion: '1.0.0',
      app: 'FinFlow',
      module: 'budgets',
      unitMode: 'major',
      exportedAt: '2026-06-01T00:00:00.000Z',
      currency: 'INR',
      count: 1,
      data: [{ category: 'Overall', period: 'monthly', amount: 50000, alertThreshold: 80 }],
    };
    const normalized = normalizeFlexibleJsonToBackupEnvelope(singleExport);
    expect(normalized.unitMode).toBe('major');
    expect(normalized.detectedModule).toBe('budgets');
    expect(normalized.envelope.data.budgets).toHaveLength(1);
  });

  it('rejects malformed JSON syntax cleanly', () => {
    expect(() =>
      parseUploadedJson(Buffer.from('{ bad json', 'utf-8'), 'broken.json', 'expenses'),
    ).toThrow('Invalid JSON syntax');
  });
});

describe('Bulletproof money, date, currency, and enum normalization', () => {
  it('parses DR/CR, European decimals, scientific notation, accounting negatives, and trailing currency codes', () => {
    expect(parseMoneyToMinor('1,250.50 INR', 'INR')).toBe(125050);
    expect(parseMoneyToMinor('450.00 DR', 'INR')).toBe(-45000);
    expect(parseMoneyToMinor('900.25 CR', 'INR')).toBe(90025);
    expect(parseMoneyToMinor('1.250,50', 'EUR')).toBe(125050);
    expect(parseMoneyToMinor('(120.00)', 'USD')).toBe(-12000);
    expect(parseMoneyToMinor('1.5e3', 'INR')).toBe(150000);
    expect(parseMoneyToMinor('−99.50', 'INR')).toBe(-9950);
    expect(parseMoneyToMinor('not-money', 'INR')).toBeNull();
  });

  it('parses diverse date formats and rejects impossible calendar dates', () => {
    expect(parseFlexibleDate('2026-04-15')).toBe('2026-04-15');
    expect(parseFlexibleDate('2026/04/15')).toBe('2026-04-15');
    expect(parseFlexibleDate('15/04/2026')).toBe('2026-04-15');
    expect(parseFlexibleDate('15-04-2026')).toBe('2026-04-15');
    expect(parseFlexibleDate('15 Apr 2026')).toBe('2026-04-15');
    expect(parseFlexibleDate('Apr 15, 2026')).toBe('2026-04-15');
    expect(parseFlexibleDate('46127')).toBe('2026-04-15'); // Excel serial
    expect(parseFlexibleDate('1776211200')).toBe('2026-04-15'); // Unix seconds
    expect(parseFlexibleDate('2026-02-31')).toBeNull();
  });

  it('normalizes currency symbols and human-friendly enum aliases', () => {
    expect(parseCurrencyOrDefault('₹').currency).toBe('INR');
    expect(parseCurrencyOrDefault('Rs.').currency).toBe('INR');
    expect(parseCurrencyOrDefault('$').currency).toBe('USD');

    expect(normalizePaymentMethod('Google Pay')).toBe('upi');
    expect(normalizePaymentMethod('PhonePe')).toBe('upi');
    expect(normalizePaymentMethod('Credit Card')).toBe('card');
    expect(normalizePaymentMethod('NEFT')).toBe('netbanking');

    expect(normalizeAccountType('Savings Account')).toBe('savings');
    expect(normalizeAccountType('Credit Card')).toBe('credit_card');
    expect(normalizeAccountType('Checking')).toBe('bank');

    expect(normalizeAssetType('Mutual Fund')).toBe('mutual_fund');
    expect(normalizeAssetType('Fixed Deposit')).toBe('fd');
    expect(normalizeAssetType('Equity')).toBe('stock');

    expect(normalizeLoanDirection('Given')).toBe('lent');
    expect(normalizeLoanDirection('Taken')).toBe('borrowed');
    expect(normalizeLoanStatus('Settled')).toBe('closed');
    expect(normalizeLoanStatus('Pending')).toBe('active');
    expect(normalizeIncomeStatus('Credited')).toBe('received');
    expect(normalizeCategoryType('Outflow')).toBe('expense');
  });

  it('recovers negative bank debit amounts as warnings instead of hard errors', () => {
    const result = validateImportRows(
      'expenses',
      [
        {
          rowNumber: 2,
          cells: {
            Date: '15 Apr 2026',
            Merchant: 'Swiggy',
            Amount: '-450.50 DR',
            Account: 'HDFC Savings',
            Category: 'Food & Dining',
            Method: 'GPay',
          },
        },
      ],
      autoMapColumns('expenses', ['Date', 'Merchant', 'Amount', 'Account', 'Category', 'Method']),
      [],
      {
        defaultCurrency: 'INR',
        knownAccountsByKey: new Map([
          ['hdfc savings', { id: 'a1', name: 'HDFC Savings', type: 'bank', currency: 'INR' }],
        ]),
        knownCategoriesByKey: new Map([
          ['expense:food & dining', { id: 'c1', name: 'Food & Dining', type: 'expense' }],
        ]),
        existingDuplicateIds: new Map(),
      },
    );

    expect(result.summary.errorCount).toBe(0);
    expect(result.summary.warningCount).toBe(1);
    expect(result.rows[0].normalized?.amountMinor).toBe(45050);
    expect(result.rows[0].normalized?.paymentMethod).toBe('upi');
    expect(result.rows[0].normalized?.date).toBe('2026-04-15');
  });

  it('validates budget rows including Overall category mapping and duplicate key generation', () => {
    const mapping = autoMapColumns('budgets', ['Category', 'Period', 'Monthly Limit', 'Alert %']);
    const result = validateImportRows(
      'budgets',
      [
        {
          rowNumber: 2,
          cells: {
            Category: 'Overall',
            Period: 'monthly',
            'Monthly Limit': '50,000',
            'Alert %': '120',
          },
        },
      ],
      mapping,
      [],
      {
        defaultCurrency: 'INR',
        knownAccountsByKey: new Map(),
        knownCategoriesByKey: new Map(),
        existingDuplicateIds: new Map([
          [buildDuplicateKey('budgets', { categoryName: null, period: 'monthly' })!, 'bud_1'],
        ]),
      },
    );

    expect(result.summary.errorCount).toBe(0);
    expect(result.rows[0].isDuplicate).toBe(true);
    expect(result.rows[0].normalized?.categoryName).toBeNull();
    expect(result.rows[0].normalized?.amountMinor).toBe(5000000);
    expect(result.rows[0].normalized?.alertThreshold).toBe(99);
  });
});

describe('AI Advisor deterministic import review', () => {
  it('fixes category typos, infers missing categories from merchants, cleans narrations, and normalizes enums/dates/amounts', () => {
    const suggestions = analyzeImportRowsDeterministic(
      'expenses',
      [
        {
          rowNumber: 2,
          cells: {
            Date: '15 Apr 2026',
            Merchant: 'UPI-SWIGGY-99887766@okicici',
            Amount: '-450.50 DR',
            Category: 'food & dinning',
            Mode: 'GPay',
          },
        },
        {
          rowNumber: 3,
          cells: {
            Date: '2026-04-16',
            Merchant: 'NETFLIX INDIA',
            Amount: '649',
            Category: 'Misc',
            Mode: 'Credit Card',
          },
        },
      ],
      {
        date: 'Date',
        merchant: 'Merchant',
        amount: 'Amount',
        category: 'Category',
        paymentMethod: 'Mode',
      },
      [
        { name: 'Food & Dining', type: 'expense' },
        { name: 'Entertainment', type: 'expense' },
      ],
      'INR',
    );

    const byKey = new Map(suggestions.map((s) => [`${s.rowNumber}:${s.field}`, s]));
    expect(byKey.get('2:date')?.suggestedValue).toBe('2026-04-15');
    expect(byKey.get('2:amount')?.suggestedValue).toBe('450.5');
    expect(byKey.get('2:merchant')?.suggestedValue).toBe('Swiggy');
    expect(byKey.get('2:category')?.suggestedValue).toBe('Food & Dining');
    expect(byKey.get('2:paymentMethod')?.suggestedValue).toBe('upi');
    expect(byKey.get('3:merchant')?.suggestedValue).toBe('Netflix India');
    expect(byKey.get('3:category')?.suggestedValue).toBe('Entertainment');
    expect(byKey.get('3:paymentMethod')?.suggestedValue).toBe('card');
  });

  it('normalizes investment asset types and uppercases ticker symbols', () => {
    const suggestions = analyzeImportRowsDeterministic(
      'investments',
      [
        {
          rowNumber: 2,
          cells: {
            'Asset Type': 'Mutual Fund',
            Symbol: 'nifty50',
          },
        },
      ],
      { assetType: 'Asset Type', symbol: 'Symbol' },
      [],
      'INR',
    );
    expect(suggestions.find((s) => s.field === 'assetType')?.suggestedValue).toBe('mutual_fund');
    expect(suggestions.find((s) => s.field === 'symbol')?.suggestedValue).toBe('NIFTY50');
  });
});

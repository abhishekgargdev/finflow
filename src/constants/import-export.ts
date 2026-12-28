import { ACCOUNT_TYPES } from './accounts';
import { CATEGORY_TYPES } from './categories';
import { SUPPORTED_CURRENCY_CODES } from './currencies';
import { PAYMENT_METHODS } from './expenses';
import { INCOME_STATUSES } from './income';
import { ASSET_TYPES } from './investments';
import { LOAN_DIRECTIONS, LOAN_INTEREST_TYPES, LOAN_STATUSES } from './loans';

export const IMPORT_ENTITY_TYPES = [
  'income',
  'expenses',
  'accounts',
  'categories',
  'budgets',
  'loans',
  'investments',
] as const;

export type ImportEntityType = (typeof IMPORT_ENTITY_TYPES)[number];

export const TEMPLATE_TYPES = [...IMPORT_ENTITY_TYPES, 'all'] as const;
export type TemplateType = (typeof TEMPLATE_TYPES)[number];

export const EXPORT_ENTITY_TYPES = [...IMPORT_ENTITY_TYPES, 'groups', 'all', 'backup'] as const;

export type ExportEntityType = (typeof EXPORT_ENTITY_TYPES)[number];

export const EXPORT_FORMATS = ['xlsx', 'csv', 'json'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const DUPLICATE_STRATEGIES = ['skip', 'overwrite', 'import_anyway'] as const;
export type DuplicateStrategy = (typeof DUPLICATE_STRATEGIES)[number];

export const UNKNOWN_RESOLUTION_ACTIONS = ['map', 'create', 'skip'] as const;
export type UnknownResolutionAction = (typeof UNKNOWN_RESOLUTION_ACTIONS)[number];

export const RESTORE_MODES = ['merge', 'replace'] as const;
export type RestoreMode = (typeof RESTORE_MODES)[number];

export const IMPORT_JOB_STATUSES = ['completed', 'partial', 'failed', 'undone'] as const;
export type ImportJobStatus = (typeof IMPORT_JOB_STATUSES)[number];

export const IMPORT_LIMITS = {
  MAX_FILE_BYTES: 5 * 1024 * 1024, // 5 MB for .xlsx / .csv
  MAX_JSON_BACKUP_BYTES: 10 * 1024 * 1024, // 10 MB for full-data JSON backup
  MAX_ROWS: 5_000,
  COMMIT_BATCH_SIZE: 100,
  CSV_STREAM_CHUNK_ROWS: 250,
  BACKUP_SCHEMA_VERSION: '1.0.0',
  ALLOWED_SPREADSHEET_EXTENSIONS: ['.xlsx', '.csv', '.json'] as const,
} as const;

export interface ImportColumnDefinition {
  key: string;
  label: string;
  required: boolean;
  dataType: 'string' | 'money' | 'number' | 'date' | 'enum' | 'tags' | 'boolean';
  description: string;
  example: string;
  allowedValues?: readonly string[];
  lookupSource?: 'accounts' | 'income_categories' | 'expense_categories';
  synonyms: readonly string[];
}

export const IMPORT_ENTITY_META: Record<
  ImportEntityType,
  {
    label: string;
    sheetName: string;
    description: string;
    supportsBalanceUpdate: boolean;
    supportsDateFilter: boolean;
  }
> = {
  income: {
    label: 'Income',
    sheetName: 'Income',
    description: 'Salary, freelance payouts, dividends, and recurring inflow entries.',
    supportsBalanceUpdate: true,
    supportsDateFilter: true,
  },
  expenses: {
    label: 'Expenses',
    sheetName: 'Expenses',
    description: 'Daily spending, card charges, UPI payments, and tagged receipts.',
    supportsBalanceUpdate: true,
    supportsDateFilter: true,
  },
  accounts: {
    label: 'Accounts',
    sheetName: 'Accounts',
    description: 'Bank accounts, cash wallets, credit cards, and investment accounts.',
    supportsBalanceUpdate: false,
    supportsDateFilter: false,
  },
  categories: {
    label: 'Categories',
    sheetName: 'Categories',
    description: 'Income and expense categories with optional monthly budgets.',
    supportsBalanceUpdate: false,
    supportsDateFilter: false,
  },
  budgets: {
    label: 'Budgets',
    sheetName: 'Budgets',
    description: 'Monthly spending limits overall or per expense category with alert thresholds.',
    supportsBalanceUpdate: false,
    supportsDateFilter: false,
  },
  loans: {
    label: 'Loans & Lending',
    sheetName: 'Loans',
    description: 'Money lent to friends or borrowed loans with interest and due dates.',
    supportsBalanceUpdate: false,
    supportsDateFilter: true,
  },
  investments: {
    label: 'Investments',
    sheetName: 'Investments',
    description: 'Stocks, mutual funds, ETFs, crypto, gold, FD, and fixed-return holdings.',
    supportsBalanceUpdate: false,
    supportsDateFilter: false,
  },
};

export const IMPORT_COLUMN_DEFINITIONS: Record<
  ImportEntityType,
  readonly ImportColumnDefinition[]
> = {
  income: [
    {
      key: 'date',
      label: 'Date',
      required: true,
      dataType: 'date',
      description: 'Transaction date in YYYY-MM-DD format (UTC).',
      example: '2026-04-01',
      synonyms: ['date', 'transaction date', 'txn date', 'received date', 'day', 'credited on'],
    },
    {
      key: 'title',
      label: 'Source / Title',
      required: true,
      dataType: 'string',
      description: 'Income source or description (e.g. Monthly Salary, Freelance Retainer).',
      example: 'Monthly Salary',
      synonyms: [
        'title',
        'source',
        'description',
        'merchant',
        'payer',
        'from',
        'narration',
        'name',
      ],
    },
    {
      key: 'amount',
      label: 'Amount',
      required: true,
      dataType: 'money',
      description:
        'Positive amount in major currency units (e.g. 85000.00). Stored as integer minor units.',
      example: '85000.00',
      synonyms: ['amount', 'value', 'credit', 'income', 'net amount', 'sum', 'total'],
    },
    {
      key: 'currency',
      label: 'Currency',
      required: false,
      dataType: 'enum',
      description: '3-letter ISO currency code. Defaults to your workspace currency (INR).',
      example: 'INR',
      allowedValues: SUPPORTED_CURRENCY_CODES,
      synonyms: ['currency', 'curr', 'ccy', 'code'],
    },
    {
      key: 'account',
      label: 'Account',
      required: true,
      dataType: 'string',
      description: 'Name of the destination account from your FinFlow accounts.',
      example: 'HDFC Savings',
      lookupSource: 'accounts',
      synonyms: ['account', 'account name', 'bank', 'wallet', 'deposited to', 'credited to'],
    },
    {
      key: 'category',
      label: 'Category',
      required: true,
      dataType: 'string',
      description: 'Income category name (e.g. Salary, Freelance, Dividends).',
      example: 'Salary',
      lookupSource: 'income_categories',
      synonyms: ['category', 'category name', 'income category', 'type', 'group'],
    },
    {
      key: 'status',
      label: 'Status',
      required: false,
      dataType: 'enum',
      description: 'Income status: received, scheduled, or cancelled (defaults to received).',
      example: 'received',
      allowedValues: INCOME_STATUSES,
      synonyms: ['status', 'state'],
    },
    {
      key: 'tags',
      label: 'Tags',
      required: false,
      dataType: 'tags',
      description: 'Comma-separated tags (e.g. payroll, primary).',
      example: 'payroll, primary',
      synonyms: ['tags', 'labels', 'tag'],
    },
    {
      key: 'notes',
      label: 'Notes',
      required: false,
      dataType: 'string',
      description: 'Optional remarks or invoice reference.',
      example: 'April payroll deposit',
      synonyms: ['notes', 'note', 'memo', 'remarks', 'comment'],
    },
  ],
  expenses: [
    {
      key: 'date',
      label: 'Date',
      required: true,
      dataType: 'date',
      description: 'Expense date in YYYY-MM-DD format (UTC).',
      example: '2026-04-04',
      synonyms: ['date', 'transaction date', 'txn date', 'spent on', 'day'],
    },
    {
      key: 'merchant',
      label: 'Merchant',
      required: true,
      dataType: 'string',
      description: 'Store, vendor, or payee name (e.g. Swiggy, Uber, Amazon).',
      example: 'Swiggy',
      synonyms: [
        'merchant',
        'vendor',
        'payee',
        'store',
        'title',
        'description',
        'narration',
        'name',
      ],
    },
    {
      key: 'amount',
      label: 'Amount',
      required: true,
      dataType: 'money',
      description: 'Positive spend amount in major currency units (e.g. 450.50).',
      example: '450.00',
      synonyms: ['amount', 'debit', 'cost', 'price', 'spend', 'value', 'total'],
    },
    {
      key: 'currency',
      label: 'Currency',
      required: false,
      dataType: 'enum',
      description: '3-letter ISO currency code. Defaults to INR.',
      example: 'INR',
      allowedValues: SUPPORTED_CURRENCY_CODES,
      synonyms: ['currency', 'curr', 'ccy'],
    },
    {
      key: 'account',
      label: 'Account',
      required: true,
      dataType: 'string',
      description: 'Account or credit card used for payment.',
      example: 'HDFC Millennia Card',
      lookupSource: 'accounts',
      synonyms: ['account', 'account name', 'bank', 'card', 'wallet', 'paid from'],
    },
    {
      key: 'category',
      label: 'Category',
      required: true,
      dataType: 'string',
      description: 'Expense category name (e.g. Food & Dining, Transport, Utilities).',
      example: 'Food & Dining',
      lookupSource: 'expense_categories',
      synonyms: ['category', 'category name', 'expense category', 'group'],
    },
    {
      key: 'paymentMethod',
      label: 'Payment Method',
      required: false,
      dataType: 'enum',
      description: 'Payment channel used for the transaction.',
      example: 'upi',
      allowedValues: PAYMENT_METHODS,
      synonyms: ['payment method', 'payment_method', 'method', 'mode', 'channel', 'paid via'],
    },
    {
      key: 'tags',
      label: 'Tags',
      required: false,
      dataType: 'tags',
      description: 'Comma-separated tags (e.g. dinner, team).',
      example: 'dinner, delivery',
      synonyms: ['tags', 'labels', 'tag'],
    },
    {
      key: 'notes',
      label: 'Notes',
      required: false,
      dataType: 'string',
      description: 'Optional notes or receipt details.',
      example: 'Dinner order with friends',
      synonyms: ['notes', 'note', 'memo', 'remarks', 'comment'],
    },
  ],
  accounts: [
    {
      key: 'name',
      label: 'Account Name',
      required: true,
      dataType: 'string',
      description: 'Unique account label (e.g. HDFC Savings, Axis Credit Card).',
      example: 'HDFC Savings',
      synonyms: ['name', 'account name', 'account', 'title'],
    },
    {
      key: 'type',
      label: 'Account Type',
      required: true,
      dataType: 'enum',
      description: 'Account classification.',
      example: 'bank',
      allowedValues: ACCOUNT_TYPES,
      synonyms: ['type', 'account type', 'kind', 'category'],
    },
    {
      key: 'currency',
      label: 'Currency',
      required: false,
      dataType: 'enum',
      description: '3-letter ISO currency code. Defaults to INR.',
      example: 'INR',
      allowedValues: SUPPORTED_CURRENCY_CODES,
      synonyms: ['currency', 'curr', 'ccy'],
    },
    {
      key: 'openingBalance',
      label: 'Opening Balance',
      required: true,
      dataType: 'money',
      description: 'Opening/current balance in major currency units.',
      example: '125000.00',
      synonyms: ['opening balance', 'opening_balance', 'balance', 'current balance', 'amount'],
    },
    {
      key: 'bankName',
      label: 'Bank / Institution',
      required: false,
      dataType: 'string',
      description: 'Issuing bank or wallet provider.',
      example: 'HDFC Bank',
      synonyms: ['bank', 'bank name', 'bank_name', 'institution', 'provider'],
    },
    {
      key: 'last4',
      label: 'Last 4 Digits',
      required: false,
      dataType: 'string',
      description: 'Optional last 4 digits of account/card number.',
      example: '4821',
      synonyms: ['last4', 'last 4', 'digits', 'ending'],
    },
    {
      key: 'creditLimit',
      label: 'Credit Limit',
      required: false,
      dataType: 'money',
      description: 'For credit cards only: total credit limit in major units.',
      example: '200000.00',
      synonyms: ['credit limit', 'credit_limit', 'limit'],
    },
  ],
  categories: [
    {
      key: 'name',
      label: 'Category Name',
      required: true,
      dataType: 'string',
      description: 'Category label (e.g. Groceries, Consulting).',
      example: 'Groceries',
      synonyms: ['name', 'category', 'category name', 'title'],
    },
    {
      key: 'type',
      label: 'Type',
      required: true,
      dataType: 'enum',
      description: 'Whether this category belongs to income or expense.',
      example: 'expense',
      allowedValues: CATEGORY_TYPES,
      synonyms: ['type', 'category type', 'kind', 'flow'],
    },
    {
      key: 'budget',
      label: 'Monthly Budget',
      required: false,
      dataType: 'money',
      description: 'Optional monthly budget limit in major currency units.',
      example: '12000.00',
      synonyms: ['budget', 'monthly budget', 'limit', 'cap'],
    },
    {
      key: 'icon',
      label: 'Icon',
      required: false,
      dataType: 'string',
      description: 'Optional icon key (defaults to folder).',
      example: 'shopping-cart',
      synonyms: ['icon'],
    },
    {
      key: 'color',
      label: 'Color',
      required: false,
      dataType: 'string',
      description: 'Optional semantic color token (e.g. sky, emerald, amber).',
      example: 'emerald',
      synonyms: ['color', 'colour', 'tone'],
    },
  ],
  budgets: [
    {
      key: 'category',
      label: 'Category',
      required: false,
      dataType: 'string',
      description:
        'Expense category name, or leave blank / enter "Overall" for a total monthly cap.',
      example: 'Food & Dining',
      lookupSource: 'expense_categories',
      synonyms: ['category', 'category name', 'expense category', 'name', 'group'],
    },
    {
      key: 'period',
      label: 'Period',
      required: false,
      dataType: 'enum',
      description: 'Budget period (defaults to monthly).',
      example: 'monthly',
      allowedValues: ['monthly'] as const,
      synonyms: ['period', 'cycle', 'frequency', 'interval'],
    },
    {
      key: 'amount',
      label: 'Monthly Limit',
      required: true,
      dataType: 'money',
      description: 'Monthly spending cap in major currency units.',
      example: '15000.00',
      synonyms: ['amount', 'limit', 'monthly limit', 'budget', 'cap', 'value'],
    },
    {
      key: 'alertThreshold',
      label: 'Alert Threshold (%)',
      required: false,
      dataType: 'number',
      description: 'Percentage at which to trigger a warning alert (50 to 99, default 80).',
      example: '80',
      synonyms: ['alert threshold', 'alert_threshold', 'threshold', 'alert', 'alert %'],
    },
  ],
  loans: [
    {
      key: 'direction',
      label: 'Direction',
      required: true,
      dataType: 'enum',
      description: 'Whether you lent money or borrowed money.',
      example: 'lent',
      allowedValues: LOAN_DIRECTIONS,
      synonyms: ['direction', 'type', 'side', 'loan type'],
    },
    {
      key: 'counterpartyName',
      label: 'Counterparty Name',
      required: true,
      dataType: 'string',
      description: 'Person or lender name.',
      example: 'Rohan Sharma',
      synonyms: ['counterparty', 'counterparty name', 'person', 'name', 'lender', 'borrower'],
    },
    {
      key: 'principal',
      label: 'Principal',
      required: true,
      dataType: 'money',
      description: 'Principal loan amount in major currency units.',
      example: '25000.00',
      synonyms: ['principal', 'amount', 'loan amount', 'sum'],
    },
    {
      key: 'currency',
      label: 'Currency',
      required: false,
      dataType: 'enum',
      description: '3-letter ISO currency code. Defaults to INR.',
      example: 'INR',
      allowedValues: SUPPORTED_CURRENCY_CODES,
      synonyms: ['currency', 'curr', 'ccy'],
    },
    {
      key: 'interestType',
      label: 'Interest Type',
      required: false,
      dataType: 'enum',
      description: 'Interest calculation method (none, simple, compound).',
      example: 'simple',
      allowedValues: LOAN_INTEREST_TYPES,
      synonyms: ['interest type', 'interest_type', 'compounding'],
    },
    {
      key: 'interestRate',
      label: 'Interest Rate (%)',
      required: false,
      dataType: 'number',
      description: 'Annual interest rate percentage (0 to 200).',
      example: '8.5',
      synonyms: ['interest rate', 'interest_rate', 'rate', 'apr', 'interest'],
    },
    {
      key: 'startDate',
      label: 'Start Date',
      required: true,
      dataType: 'date',
      description: 'Loan disbursement date (YYYY-MM-DD).',
      example: '2026-01-15',
      synonyms: ['start date', 'start_date', 'date', 'disbursed on'],
    },
    {
      key: 'dueDate',
      label: 'Due Date',
      required: false,
      dataType: 'date',
      description: 'Expected repayment date (YYYY-MM-DD).',
      example: '2026-07-15',
      synonyms: ['due date', 'due_date', 'maturity date', 'end date'],
    },
    {
      key: 'status',
      label: 'Status',
      required: false,
      dataType: 'enum',
      description: 'Loan status (active, partial, closed, overdue).',
      example: 'active',
      allowedValues: LOAN_STATUSES,
      synonyms: ['status', 'state'],
    },
    {
      key: 'counterpartyEmail',
      label: 'Email',
      required: false,
      dataType: 'string',
      description: 'Optional counterparty email address.',
      example: 'rohan@example.com',
      synonyms: ['email', 'counterparty email', 'contact email'],
    },
    {
      key: 'counterpartyPhone',
      label: 'Phone',
      required: false,
      dataType: 'string',
      description: 'Optional counterparty phone number.',
      example: '+91-9876543210',
      synonyms: ['phone', 'mobile', 'counterparty phone'],
    },
    {
      key: 'notes',
      label: 'Notes',
      required: false,
      dataType: 'string',
      description: 'Optional loan terms or remarks.',
      example: 'Short-term travel advance',
      synonyms: ['notes', 'note', 'remarks', 'memo'],
    },
  ],
  investments: [
    {
      key: 'assetType',
      label: 'Asset Type',
      required: true,
      dataType: 'enum',
      description:
        'Asset class (stock, mutual_fund, etf, crypto, gold, silver, fd, rd, ppf, nps, bond, real_estate, other).',
      example: 'stock',
      allowedValues: ASSET_TYPES,
      synonyms: ['asset type', 'asset_type', 'type', 'class', 'instrument'],
    },
    {
      key: 'symbol',
      label: 'Symbol / Ticker',
      required: true,
      dataType: 'string',
      description:
        'Ticker symbol, AMFI scheme code, or unique identifier (e.g. RELIANCE, NIFTYBEES, BTC).',
      example: 'RELIANCE',
      synonyms: ['symbol', 'ticker', 'code', 'isin', 'scheme code'],
    },
    {
      key: 'name',
      label: 'Holding Name',
      required: true,
      dataType: 'string',
      description: 'Full asset name.',
      example: 'Reliance Industries Ltd',
      synonyms: ['name', 'holding', 'holding name', 'company', 'fund name', 'title'],
    },
    {
      key: 'exchange',
      label: 'Exchange',
      required: false,
      dataType: 'string',
      description: 'Exchange code (e.g. NSE, BSE, NASDAQ, AMFI).',
      example: 'NSE',
      synonyms: ['exchange', 'market', 'platform'],
    },
    {
      key: 'quantity',
      label: 'Quantity',
      required: true,
      dataType: 'number',
      description: 'Number of units/shares held (supports fractional units).',
      example: '15',
      synonyms: ['quantity', 'qty', 'units', 'shares', 'volume'],
    },
    {
      key: 'avgBuyPrice',
      label: 'Avg Buy Price',
      required: true,
      dataType: 'money',
      description: 'Average purchase price per unit in major currency units.',
      example: '2450.50',
      synonyms: [
        'avg buy price',
        'avg_buy_price',
        'average price',
        'buy price',
        'cost',
        'price',
        'nav',
      ],
    },
    {
      key: 'currency',
      label: 'Currency',
      required: false,
      dataType: 'enum',
      description: '3-letter ISO currency code. Defaults to INR.',
      example: 'INR',
      allowedValues: SUPPORTED_CURRENCY_CODES,
      synonyms: ['currency', 'curr', 'ccy'],
    },
    {
      key: 'account',
      label: 'Account',
      required: false,
      dataType: 'string',
      description: 'Optional linked brokerage/investment account name.',
      example: 'Zerodha Demat',
      lookupSource: 'accounts',
      synonyms: ['account', 'account name', 'broker', 'demat'],
    },
    {
      key: 'notes',
      label: 'Notes',
      required: false,
      dataType: 'string',
      description: 'Optional investment thesis or notes.',
      example: 'Core long-term allocation',
      synonyms: ['notes', 'note', 'remarks', 'memo'],
    },
  ],
};

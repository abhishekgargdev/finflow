export const LOAN_DIRECTIONS = ['lent', 'borrowed'] as const;
export type LoanDirection = (typeof LOAN_DIRECTIONS)[number];

export const LOAN_DIRECTION_LABELS: Record<LoanDirection, string> = {
  lent: 'I Lent',
  borrowed: 'I Borrowed',
};

export const LOAN_INTEREST_TYPES = ['none', 'simple', 'compound'] as const;
export type LoanInterestType = (typeof LOAN_INTEREST_TYPES)[number];

export const LOAN_INTEREST_TYPE_LABELS: Record<LoanInterestType, string> = {
  none: 'No Interest (0%)',
  simple: 'Simple Interest',
  compound: 'Compound Interest (Monthly)',
};

export const LOAN_STATUSES = ['active', 'partial', 'closed', 'overdue'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  active: 'Active',
  partial: 'Partially Paid',
  closed: 'Closed',
  overdue: 'Overdue',
};

export const LOAN_EMI_FREQUENCIES = ['weekly', 'biweekly', 'monthly', 'quarterly'] as const;
export type LoanEmiFrequency = (typeof LOAN_EMI_FREQUENCIES)[number];

export const LOAN_EMI_FREQUENCY_LABELS: Record<LoanEmiFrequency, string> = {
  weekly: 'Weekly',
  biweekly: 'Bi-Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
};

export const LOAN_EMI_PERIODS_PER_YEAR: Record<LoanEmiFrequency, number> = {
  weekly: 52,
  biweekly: 26,
  monthly: 12,
  quarterly: 4,
};

export const LOAN_PAYMENT_TYPES = ['principal', 'interest', 'full'] as const;
export type LoanPaymentType = (typeof LOAN_PAYMENT_TYPES)[number];

export const LOAN_PAYMENT_TYPE_LABELS: Record<LoanPaymentType, string> = {
  principal: 'Principal',
  interest: 'Interest',
  full: 'Full / Combined',
};

export const LOAN_LIMITS = {
  MIN_PRINCIPAL_MINOR: 1,
  MAX_PRINCIPAL_MINOR: 100_000_000_000, // 1B major units
  MAX_INTEREST_RATE_PERCENT: 200,
  MIN_EMI_INSTALLMENTS: 1,
  MAX_EMI_INSTALLMENTS: 600,
  MAX_ATTACHMENTS: 5,
  MAX_NOTES_LENGTH: 1000,
  MAX_COUNTERPARTY_NAME_LENGTH: 120,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  UPCOMING_DUE_WINDOW_DAYS: 7,
} as const;

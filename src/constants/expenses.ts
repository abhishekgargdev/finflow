export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'netbanking', 'other'] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface PaymentMethodMeta {
  value: PaymentMethod;
  label: string;
  shortLabel: string;
}

export const PAYMENT_METHOD_META: Record<PaymentMethod, PaymentMethodMeta> = {
  upi: { value: 'upi', label: 'UPI', shortLabel: 'UPI' },
  card: { value: 'card', label: 'Debit / Credit Card', shortLabel: 'Card' },
  cash: { value: 'cash', label: 'Cash', shortLabel: 'Cash' },
  netbanking: { value: 'netbanking', label: 'Net Banking', shortLabel: 'NetBanking' },
  other: { value: 'other', label: 'Other', shortLabel: 'Other' },
};

export const BUDGET_PERIODS = ['monthly'] as const;

export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];

export const BUDGET_ALERT_LEVELS = ['none', 'warning', 'exceeded'] as const;

export type BudgetAlertLevel = (typeof BUDGET_ALERT_LEVELS)[number];

export const EXPENSE_LIMITS = {
  MAX_MERCHANT_LENGTH: 120,
  MAX_NOTES_LENGTH: 1000,
  MAX_TAGS: 10,
  MAX_TAG_LENGTH: 32,
  MAX_ATTACHMENTS: 5,
  MAX_RECEIPT_BYTES: 10 * 1024 * 1024, // 10 MB via MediaService
  ALLOWED_RECEIPT_MIME_TYPES: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ] as const,
  MAX_BULK_IDS: 100,
  MAX_LIST_LIMIT: 100,
  DEFAULT_LIST_LIMIT: 20,
  MAX_FUTURE_DAYS: 365,
  MAX_SMART_PARSE_CHARS: 240,
  DEFAULT_BUDGET_ALERT_THRESHOLD: 80,
  MIN_BUDGET_ALERT_THRESHOLD: 50,
  MAX_BUDGET_ALERT_THRESHOLD: 100,
} as const;

export const EXPENSE_SORT_FIELDS = ['date', 'amount', 'merchant', 'createdAt'] as const;

export type ExpenseSortField = (typeof EXPENSE_SORT_FIELDS)[number];

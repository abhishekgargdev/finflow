export const BILL_TYPES = [
  'utility',
  'rent',
  'subscription',
  'insurance',
  'emi',
  'credit_card',
  'tax',
  'other',
] as const;

export type BillType = (typeof BILL_TYPES)[number];

export const BILL_AMOUNT_MODES = ['fixed', 'estimated'] as const;
export type BillAmountMode = (typeof BILL_AMOUNT_MODES)[number];

export const BILL_FREQUENCIES = ['monthly', 'quarterly', 'yearly', 'custom'] as const;
export type BillFrequency = (typeof BILL_FREQUENCIES)[number];

export const BILL_STATUSES = ['active', 'paused', 'cancelled', 'completed'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export const BILL_PAYMENT_STATUSES = ['upcoming', 'paid', 'overdue', 'skipped'] as const;
export type BillPaymentStatus = (typeof BILL_PAYMENT_STATUSES)[number];

export const CALENDAR_EVENT_KINDS = [
  'bill',
  'subscription',
  'emi',
  'credit_card',
  'loan_due',
  'salary',
  'sip',
] as const;

export type CalendarEventKind = (typeof CALENDAR_EVENT_KINDS)[number];

export const CALENDAR_VIEWS = ['month', 'week', 'agenda'] as const;
export type CalendarViewMode = (typeof CALENDAR_VIEWS)[number];

export const BILL_LIMITS = {
  MAX_NAME_LENGTH: 120,
  MAX_PROVIDER_LENGTH: 100,
  MAX_NOTES_LENGTH: 1000,
  MAX_URL_LENGTH: 500,
  MAX_REMINDER_DAYS: 60,
  MAX_REMINDER_ENTRIES: 5,
  MAX_CUSTOM_INTERVAL_DAYS: 365,
  MAX_SNOOZE_DAYS: 30,
  DEFAULT_REMINDER_DAYS: [7, 3, 1] as readonly number[],
  DEFAULT_PAGE_SIZE: 25,
  MAX_PAGE_SIZE: 100,
  MAX_CALENDAR_SPAN_DAYS: 120,
  MAX_PRICE_HISTORY_ENTRIES: 24,
} as const;

export const BILL_TYPE_META: Record<
  BillType,
  { label: string; shortLabel: string; tone: 'sky' | 'violet' | 'amber' | 'rose' | 'emerald' | 'slate' }
> = {
  utility: { label: 'Utility', shortLabel: 'Utility', tone: 'sky' },
  rent: { label: 'Rent & Housing', shortLabel: 'Rent', tone: 'amber' },
  subscription: { label: 'Subscription', shortLabel: 'Sub', tone: 'violet' },
  insurance: { label: 'Insurance', shortLabel: 'Insurance', tone: 'emerald' },
  emi: { label: 'EMI', shortLabel: 'EMI', tone: 'rose' },
  credit_card: { label: 'Credit Card', shortLabel: 'Card', tone: 'rose' },
  tax: { label: 'Tax', shortLabel: 'Tax', tone: 'amber' },
  other: { label: 'Other Bill', shortLabel: 'Other', tone: 'slate' },
};

export const BILL_FREQUENCY_LABELS: Record<BillFrequency, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
  custom: 'Custom',
};

export const CALENDAR_KIND_META: Record<
  CalendarEventKind,
  { label: string; dotClass: string; chipClass: string; borderClass: string }
> = {
  bill: {
    label: 'Bills',
    dotClass: 'bg-sky-500',
    chipClass: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
    borderClass: 'border-sky-500/30',
  },
  subscription: {
    label: 'Subscriptions',
    dotClass: 'bg-violet-500',
    chipClass: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
    borderClass: 'border-violet-500/30',
  },
  emi: {
    label: 'EMIs',
    dotClass: 'bg-amber-500',
    chipClass: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    borderClass: 'border-amber-500/30',
  },
  credit_card: {
    label: 'Credit Cards',
    dotClass: 'bg-rose-500',
    chipClass: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    borderClass: 'border-rose-500/30',
  },
  loan_due: {
    label: 'Loan Dues',
    dotClass: 'bg-orange-500',
    chipClass: 'bg-orange-500/12 text-orange-400 border-orange-500/25',
    borderClass: 'border-orange-500/30',
  },
  salary: {
    label: 'Salary & Income',
    dotClass: 'bg-emerald-500',
    chipClass: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    borderClass: 'border-emerald-500/30',
  },
  sip: {
    label: 'SIPs',
    dotClass: 'bg-cyan-500',
    chipClass: 'bg-cyan-500/12 text-cyan-400 border-cyan-500/25',
    borderClass: 'border-cyan-500/30',
  },
};

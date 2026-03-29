export const INCOME_STATUSES = ['received', 'scheduled', 'cancelled'] as const;
export type IncomeStatus = (typeof INCOME_STATUSES)[number];

export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export const INCOME_SORT_FIELDS = ['date', 'amount', 'title', 'createdAt'] as const;
export type IncomeSortField = (typeof INCOME_SORT_FIELDS)[number];

export const INCOME_STATUS_META: Record<
  IncomeStatus,
  { label: string; description: string; badgeVariant: 'gain' | 'info' | 'default' }
> = {
  received: {
    label: 'Received',
    description: 'Credited to account balance',
    badgeVariant: 'gain',
  },
  scheduled: {
    label: 'Scheduled',
    description: 'Planned future inflow (does not affect balance until received)',
    badgeVariant: 'info',
  },
  cancelled: {
    label: 'Cancelled',
    description: 'Excluded from totals and account balance',
    badgeVariant: 'default',
  },
};

export const RECURRENCE_FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

export const INCOME_LIMITS = {
  MIN_TITLE_LENGTH: 2,
  MAX_TITLE_LENGTH: 120,
  MAX_NOTES_LENGTH: 1000,
  MAX_TAGS: 10,
  MAX_ATTACHMENTS: 5,
  MAX_BULK_IDS: 100,
  MAX_FUTURE_DAYS: 366,
  MAX_RECURRENCE_INTERVAL: 365,
  MAX_CRON_OCCURRENCES_PER_TEMPLATE: 31,
  LAST_USED_STORAGE_KEY: 'finflow:income:last-used',
} as const;

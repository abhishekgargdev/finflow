import type { CategoryIconKey, CategoryTone } from '@/constants/categories';

export const ACCOUNT_TYPES = [
  'bank',
  'cash',
  'wallet',
  'credit_card',
  'savings',
  'other',
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface AccountTypeMeta {
  type: AccountType;
  label: string;
  shortLabel: string;
  defaultIcon: CategoryIconKey;
  defaultColor: CategoryTone;
  isLiability: boolean;
}

export const ACCOUNT_TYPE_OPTIONS: readonly AccountTypeMeta[] = [
  {
    type: 'bank',
    label: 'Bank Account',
    shortLabel: 'Bank',
    defaultIcon: 'landmark',
    defaultColor: 'sky',
    isLiability: false,
  },
  {
    type: 'savings',
    label: 'Savings Account',
    shortLabel: 'Savings',
    defaultIcon: 'piggy-bank',
    defaultColor: 'emerald',
    isLiability: false,
  },
  {
    type: 'cash',
    label: 'Cash',
    shortLabel: 'Cash',
    defaultIcon: 'wallet',
    defaultColor: 'teal',
    isLiability: false,
  },
  {
    type: 'wallet',
    label: 'Digital Wallet',
    shortLabel: 'Wallet',
    defaultIcon: 'wifi',
    defaultColor: 'indigo',
    isLiability: false,
  },
  {
    type: 'credit_card',
    label: 'Credit Card',
    shortLabel: 'Credit Card',
    defaultIcon: 'credit-card',
    defaultColor: 'rose',
    isLiability: true,
  },
  {
    type: 'other',
    label: 'Other Account',
    shortLabel: 'Other',
    defaultIcon: 'folder',
    defaultColor: 'slate',
    isLiability: false,
  },
] as const;

export const ACCOUNT_TYPE_MAP: Record<AccountType, AccountTypeMeta> = Object.fromEntries(
  ACCOUNT_TYPE_OPTIONS.map((item) => [item.type, item]),
) as Record<AccountType, AccountTypeMeta>;

export const ACCOUNT_LIMITS = {
  MIN_NAME_LENGTH: 2,
  MAX_NAME_LENGTH: 60,
  MAX_BANK_NAME_LENGTH: 60,
  MAX_REASON_LENGTH: 240,
  MAX_NOTE_LENGTH: 240,
  MAX_ACCOUNTS_PER_LIST: 200,
  CREDIT_UTILIZATION_WARNING_PERCENT: 30,
  CREDIT_UTILIZATION_CRITICAL_PERCENT: 75,
  DUE_REMINDER_WINDOW_DAYS: 7,
} as const;

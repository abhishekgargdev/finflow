import { z } from 'zod';
import { ACCOUNT_LIMITS, ACCOUNT_TYPES, type AccountType } from '@/constants/accounts';
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  type CategoryIconKey,
  type CategoryTone,
} from '@/constants/categories';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';

const objectIdRegex = /^[a-f0-9]{24}$/i;
const last4Regex = /^\d{4}$/;

export const accountObjectIdSchema = z
  .string()
  .trim()
  .regex(objectIdRegex, 'Must be a valid identifier');

export const accountTypeSchema = z.enum(ACCOUNT_TYPES);
export const accountCurrencySchema = z.enum(SUPPORTED_CURRENCY_CODES);
export const accountIconSchema = z.enum(CATEGORY_ICON_KEYS);
export const accountColorSchema = z.enum(CATEGORY_COLOR_KEYS);

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

const optionalLast4Schema = z
  .string()
  .trim()
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .refine((value) => value === null || last4Regex.test(value), {
    message: 'Last 4 digits must be exactly 4 numbers',
  });

const optionalBankNameSchema = z
  .string()
  .trim()
  .max(ACCOUNT_LIMITS.MAX_BANK_NAME_LENGTH, 'Bank name cannot exceed 60 characters')
  .transform((value) => (value === '' ? null : value))
  .nullable();

const optionalDayOfMonthSchema = z
  .number({ error: 'Day must be a whole number between 1 and 31' })
  .int('Day must be an integer')
  .min(1, 'Day must be between 1 and 31')
  .max(31, 'Day must be between 1 and 31')
  .nullable();

const minorAmountSignedSchema = z
  .number({ error: 'Amount must be a whole minor-unit integer' })
  .int('Money must be stored as integer minor units')
  .min(-1_000_000_000_000, 'Amount is out of supported range')
  .max(1_000_000_000_000, 'Amount is out of supported range');

export const createAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        ACCOUNT_LIMITS.MIN_NAME_LENGTH,
        `Account name must be at least ${ACCOUNT_LIMITS.MIN_NAME_LENGTH} characters`,
      )
      .max(
        ACCOUNT_LIMITS.MAX_NAME_LENGTH,
        `Account name cannot exceed ${ACCOUNT_LIMITS.MAX_NAME_LENGTH} characters`,
      ),
    type: accountTypeSchema,
    bankName: optionalBankNameSchema.optional().default(null),
    last4: optionalLast4Schema.optional().default(null),
    currency: accountCurrencySchema.default(DEFAULT_CURRENCY),
    /** Opening balance stored strictly in integer minor units (e.g. paise/cents). */
    openingBalance: minorAmountSignedSchema.default(0),
    /** Optional low-balance reminder threshold in integer minor units. */
    minimumBalance: z
      .number({ error: 'Minimum balance must be a non-negative integer in minor units' })
      .int('Minimum balance must be integer minor units')
      .nonnegative('Minimum balance cannot be negative')
      .max(1_000_000_000_000)
      .nullable()
      .optional()
      .default(null),
    color: accountColorSchema.default('sky'),
    icon: accountIconSchema.default('landmark'),
    isDefault: z.boolean().optional().default(false),
    creditLimit: z
      .number({ error: 'Credit limit must be a positive integer in minor units' })
      .int('Credit limit must be integer minor units')
      .positive('Credit limit must be greater than zero')
      .max(1_000_000_000_000)
      .nullable()
      .optional()
      .default(null),
    billingDay: optionalDayOfMonthSchema.optional().default(null),
    dueDay: optionalDayOfMonthSchema.optional().default(null),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'credit_card' && (!data.creditLimit || data.creditLimit <= 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['creditLimit'],
        message: 'Credit limit is required for credit card accounts',
      });
    }
  });

export const updateAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(ACCOUNT_LIMITS.MIN_NAME_LENGTH)
      .max(ACCOUNT_LIMITS.MAX_NAME_LENGTH)
      .optional(),
    bankName: optionalBankNameSchema.optional(),
    last4: optionalLast4Schema.optional(),
    color: accountColorSchema.optional(),
    icon: accountIconSchema.optional(),
    isDefault: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    minimumBalance: z.number().int().nonnegative().max(1_000_000_000_000).nullable().optional(),
    creditLimit: z.number().int().positive().max(1_000_000_000_000).nullable().optional(),
    billingDay: optionalDayOfMonthSchema.optional(),
    dueDay: optionalDayOfMonthSchema.optional(),
    restore: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listAccountsQuerySchema = z.object({
  type: accountTypeSchema.optional(),
  includeArchived: booleanQuerySchema.optional().default(false),
  search: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  sortBy: z
    .enum(['sortOrder', 'name', 'currentBalance', 'createdAt'])
    .optional()
    .default('sortOrder'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
});

export const deleteAccountQuerySchema = z.object({
  archiveOnly: booleanQuerySchema.optional().default(false),
});

export const transferAccountsSchema = z
  .object({
    fromAccountId: accountObjectIdSchema,
    toAccountId: accountObjectIdSchema,
    /** Positive integer minor units transferred out of source and into destination. */
    amountMinor: z
      .number({ error: 'Transfer amount must be an integer in minor units' })
      .int('Transfer amount must be integer minor units')
      .positive('Transfer amount must be greater than zero')
      .max(1_000_000_000_000),
    /** Optional transfer fee deducted from source account in minor units. */
    feeMinor: z
      .number({ error: 'Transfer fee must be an integer in minor units' })
      .int('Transfer fee must be integer minor units')
      .nonnegative('Transfer fee cannot be negative')
      .max(100_000_000_000)
      .optional()
      .default(0),
    note: z
      .string()
      .trim()
      .max(ACCOUNT_LIMITS.MAX_NOTE_LENGTH, 'Note cannot exceed 240 characters')
      .optional()
      .default(''),
    occurredAt: z.string().datetime().optional(),
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    message: 'Source and destination accounts must be different',
    path: ['toAccountId'],
  });

export const adjustBalanceSchema = z.object({
  /** Target balance in integer minor units. */
  newBalanceMinor: minorAmountSignedSchema,
  reason: z
    .string()
    .trim()
    .min(3, 'Provide a short reason for this balance adjustment')
    .max(ACCOUNT_LIMITS.MAX_REASON_LENGTH, 'Reason cannot exceed 240 characters'),
});

export const reconcileAccountSchema = z.object({
  applyFix: z.boolean().optional().default(false),
});

export const reorderAccountsSchema = z.object({
  orderedIds: z
    .array(accountObjectIdSchema)
    .min(1, 'Provide at least one account ID')
    .max(ACCOUNT_LIMITS.MAX_ACCOUNTS_PER_LIST)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Account IDs must be unique',
    }),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type ListAccountsQuery = z.infer<typeof listAccountsQuerySchema>;
export type DeleteAccountQuery = z.infer<typeof deleteAccountQuerySchema>;
export type TransferAccountsInput = z.infer<typeof transferAccountsSchema>;
export type AdjustBalanceInput = z.infer<typeof adjustBalanceSchema>;
export type ReconcileAccountInput = z.infer<typeof reconcileAccountSchema>;
export type ReorderAccountsInput = z.infer<typeof reorderAccountsSchema>;

export type CreditUtilizationStatus = 'healthy' | 'warning' | 'critical';

export interface CreditCardMetrics {
  creditLimitMinor: number;
  usedMinor: number;
  availableMinor: number;
  utilizationPercent: number;
  status: CreditUtilizationStatus;
  billingDay: number | null;
  dueDay: number | null;
  nextDueDateIso: string | null;
  daysUntilDue: number | null;
  dueSoon: boolean;
  dueReminderText: string | null;
}

export interface AccountDTO {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  bankName: string | null;
  last4: string | null;
  currency: CurrencyCode;
  openingBalance: number;
  currentBalance: number;
  minimumBalance: number | null;
  color: CategoryTone;
  icon: CategoryIconKey;
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  creditLimit: number | null;
  billingDay: number | null;
  dueDay: number | null;
  creditMetrics: CreditCardMetrics | null;
  createdAt: string;
  updatedAt: string;
}

export interface NetWorthSummary {
  netWorthMinor: number;
  totalAssetsMinor: number;
  totalLiabilitiesMinor: number;
  totalCreditLimitMinor: number;
  totalCreditUsedMinor: number;
  creditUtilizationPercent: number;
  activeAccountsCount: number;
  archivedAccountsCount: number;
}

export interface AccountsOverviewResponse {
  accounts: AccountDTO[];
  summary: NetWorthSummary;
}

export interface TransferDTO {
  id: string;
  userId: string;
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
  feeMinor: number;
  currency: CurrencyCode;
  note: string;
  occurredAt: string;
  createdAt: string;
}

export interface BalanceAdjustmentDTO {
  id: string;
  userId: string;
  accountId: string;
  previousBalanceMinor: number;
  newBalanceMinor: number;
  deltaMinor: number;
  reason: string;
  performedAt: string;
}

export interface ReconciliationResult {
  accountId: string;
  openingBalanceMinor: number;
  transactionDeltaMinor: number;
  transferInMinor: number;
  transferOutMinor: number;
  transferFeesMinor: number;
  adjustmentDeltaMinor: number;
  derivedBalanceMinor: number;
  storedBalanceMinor: number;
  discrepancyMinor: number;
  isReconciled: boolean;
  appliedFix: boolean;
}

export interface BalanceTrendPoint {
  monthKey: string;
  label: string;
  balanceMinor: number;
  inflowMinor: number;
  outflowMinor: number;
}

export interface AccountActivityRow {
  id: string;
  kind: 'transaction' | 'transfer' | 'adjustment';
  title: string;
  subtitle: string;
  direction: 'in' | 'out' | 'neutral';
  amountMinor: number;
  feeMinor?: number;
  occurredAt: string;
}

export interface AccountDetailResponse {
  account: AccountDTO;
  monthlyInflowMinor: number;
  monthlyOutflowMinor: number;
  netMonthlyMinor: number;
  balanceTrend: BalanceTrendPoint[];
  recentActivity: AccountActivityRow[];
  reconciliation: ReconciliationResult;
}

export interface DeleteAccountResult {
  accountId: string;
  action: 'deleted' | 'archived';
  linkedRecordsCount: number;
}

import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  BUDGET_PERIODS,
  EXPENSE_LIMITS,
  EXPENSE_SORT_FIELDS,
  PAYMENT_METHODS,
  type BudgetAlertLevel,
  type BudgetPeriod,
  type PaymentMethod,
} from '@/constants/expenses';
import { RECURRENCE_FREQUENCIES, type RecurrenceFrequency } from '@/constants/income';

const objectIdLikeSchema = z
  .string()
  .trim()
  .min(1, 'Identifier is required')
  .max(64, 'Invalid identifier');

const SAFE_RECEIPT_DATA_URL_PATTERN =
  /^data:(?:image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

function isSafeAttachmentUrl(raw: string): boolean {
  if (raw.startsWith('/api/media/')) {
    return true;
  }
  if (SAFE_RECEIPT_DATA_URL_PATTERN.test(raw)) {
    return raw.length <= Math.ceil(EXPENSE_LIMITS.MAX_RECEIPT_BYTES * 1.4) + 128;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const expenseAttachmentSchema = z.object({
  name: z.string().trim().min(1, 'Receipt name is required').max(140),
  url: z
    .string()
    .trim()
    .min(1, 'Receipt URL is required')
    .refine(
      isSafeAttachmentUrl,
      'Receipt must be an uploaded JPEG, PNG, WebP, or PDF file or HTTPS URL',
    ),
  mimeType: z.string().trim().max(100).optional(),
  sizeBytes: z.number().int().min(0).max(EXPENSE_LIMITS.MAX_RECEIPT_BYTES).optional(),
  mediaId: z.string().trim().max(120).optional(),
  publicId: z.string().trim().max(260).optional(),
  thumbnailUrl: z.string().trim().max(2000).optional(),
});

export const expenseRecurrenceRuleSchema = z
  .object({
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: z.number().int().min(1).max(365).default(1),
    startDate: z.coerce.date(),
    endDate: z.coerce.date().nullable().optional(),
  })
  .refine((rule) => !rule.endDate || rule.endDate.getTime() >= rule.startDate.getTime(), {
    message: 'Recurrence end date must be on or after the start date',
    path: ['endDate'],
  });

const dateNotBeyondOneYearSchema = z.coerce.date().refine(
  (value) => {
    const maxAllowed = new Date();
    maxAllowed.setUTCFullYear(maxAllowed.getUTCFullYear() + 1);
    maxAllowed.setUTCHours(23, 59, 59, 999);
    return value.getTime() <= maxAllowed.getTime();
  },
  { message: 'Date cannot be more than 1 year ahead' },
);

const normalizedTagsSchema = z
  .array(z.string().trim().min(1).max(EXPENSE_LIMITS.MAX_TAG_LENGTH))
  .max(EXPENSE_LIMITS.MAX_TAGS, `At most ${EXPENSE_LIMITS.MAX_TAGS} tags allowed`)
  .transform((items) => Array.from(new Set(items.map((item) => item.trim()).filter(Boolean))));

export const createExpenseSchema = z
  .object({
    accountId: objectIdLikeSchema,
    categoryId: objectIdLikeSchema,
    subCategoryId: objectIdLikeSchema.nullable().optional(),
    amount: z
      .number({ error: 'Amount is required' })
      .int('Amount must be integer minor units')
      .positive('Amount must be greater than zero'),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
    date: dateNotBeyondOneYearSchema,
    merchant: z
      .string()
      .trim()
      .min(1, 'Merchant or payee is required')
      .max(EXPENSE_LIMITS.MAX_MERCHANT_LENGTH),
    notes: z.string().trim().max(EXPENSE_LIMITS.MAX_NOTES_LENGTH).optional().default(''),
    tags: normalizedTagsSchema.optional().default([]),
    paymentMethod: z.enum(PAYMENT_METHODS).optional().default('upi'),
    attachments: z
      .array(expenseAttachmentSchema)
      .max(EXPENSE_LIMITS.MAX_ATTACHMENTS)
      .optional()
      .default([]),
    isRecurring: z.boolean().optional().default(false),
    recurrenceRule: expenseRecurrenceRuleSchema.nullable().optional(),
    isSplit: z.boolean().optional().default(false),
    groupExpenseId: objectIdLikeSchema.nullable().optional(),
  })
  .refine((data) => !data.isRecurring || Boolean(data.recurrenceRule), {
    message: 'Recurrence schedule is required when recurring is enabled',
    path: ['recurrenceRule'],
  });

export const updateExpenseSchema = z
  .object({
    accountId: objectIdLikeSchema.optional(),
    categoryId: objectIdLikeSchema.optional(),
    subCategoryId: objectIdLikeSchema.nullable().optional(),
    amount: z
      .number()
      .int('Amount must be integer minor units')
      .positive('Amount must be greater than zero')
      .optional(),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
    date: dateNotBeyondOneYearSchema.optional(),
    merchant: z.string().trim().min(1).max(EXPENSE_LIMITS.MAX_MERCHANT_LENGTH).optional(),
    notes: z.string().trim().max(EXPENSE_LIMITS.MAX_NOTES_LENGTH).optional(),
    tags: normalizedTagsSchema.optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
    attachments: z.array(expenseAttachmentSchema).max(EXPENSE_LIMITS.MAX_ATTACHMENTS).optional(),
    isRecurring: z.boolean().optional(),
    recurrenceRule: expenseRecurrenceRuleSchema.nullable().optional(),
    isSplit: z.boolean().optional(),
    groupExpenseId: objectIdLikeSchema.nullable().optional(),
    restore: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listExpensesQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  accountId: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  subCategoryId: z.string().trim().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  tag: z.string().trim().max(EXPENSE_LIMITS.MAX_TAG_LENGTH).optional(),
  isRecurring: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  isSplit: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  minAmount: z.coerce.number().int().min(0).optional(),
  maxAmount: z.coerce.number().int().min(0).optional(),
  search: z.string().trim().max(120).optional(),
  sortBy: z.enum(EXPENSE_SORT_FIELDS).optional().default('date'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(EXPENSE_LIMITS.MAX_LIST_LIMIT)
    .optional()
    .default(EXPENSE_LIMITS.DEFAULT_LIST_LIMIT),
});

export const bulkExpensesSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('delete'),
    ids: z.array(objectIdLikeSchema).min(1).max(EXPENSE_LIMITS.MAX_BULK_IDS),
  }),
  z.object({
    action: z.literal('changeCategory'),
    ids: z.array(objectIdLikeSchema).min(1).max(EXPENSE_LIMITS.MAX_BULK_IDS),
    categoryId: objectIdLikeSchema,
    subCategoryId: objectIdLikeSchema.nullable().optional(),
  }),
]);

export const expenseSummaryQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must follow YYYY-MM format')
    .optional(),
});

export const suggestCategoryQuerySchema = z.object({
  merchant: z.string().trim().min(2, 'Enter at least 2 characters').max(120),
});

export const smartParseExpenseSchema = z.object({
  text: z
    .string()
    .trim()
    .min(3, 'Describe an expense (e.g. "Swiggy 450 yesterday")')
    .max(EXPENSE_LIMITS.MAX_SMART_PARSE_CHARS, 'Input is too long'),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
  referenceDate: z.string().trim().optional(),
});

export const createBudgetSchema = z.object({
  categoryId: objectIdLikeSchema.nullable().optional().default(null),
  period: z.enum(BUDGET_PERIODS).optional().default('monthly'),
  amount: z
    .number({ error: 'Budget amount is required' })
    .int('Budget must be integer minor units')
    .positive('Budget must be greater than zero'),
  alertThreshold: z
    .number()
    .int()
    .min(EXPENSE_LIMITS.MIN_BUDGET_ALERT_THRESHOLD)
    .max(EXPENSE_LIMITS.MAX_BUDGET_ALERT_THRESHOLD)
    .optional()
    .default(EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD),
});

export const updateBudgetSchema = z
  .object({
    amount: z.number().int().positive('Budget must be greater than zero').optional(),
    alertThreshold: z
      .number()
      .int()
      .min(EXPENSE_LIMITS.MIN_BUDGET_ALERT_THRESHOLD)
      .max(EXPENSE_LIMITS.MAX_BUDGET_ALERT_THRESHOLD)
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide amount or alertThreshold to update',
  });

export const listBudgetsQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must follow YYYY-MM format')
    .optional(),
});

export type ExpenseAttachmentDTO = z.infer<typeof expenseAttachmentSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
export type BulkExpensesInput = z.infer<typeof bulkExpensesSchema>;
export type ExpenseSummaryQuery = z.infer<typeof expenseSummaryQuerySchema>;
export type SmartParseExpenseInput = z.infer<typeof smartParseExpenseSchema>;
export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;

export interface ExpenseRecurrenceRuleDTO {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunAt: string | null;
}

export interface ExpenseDTO {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string;
  subCategoryId: string | null;
  amount: number;
  currency: CurrencyCode;
  date: string;
  merchant: string;
  notes: string;
  tags: string[];
  paymentMethod: PaymentMethod;
  attachments: ExpenseAttachmentDTO[];
  isRecurring: boolean;
  recurrenceRule: ExpenseRecurrenceRuleDTO | null;
  recurrenceParentId: string | null;
  isSplit: boolean;
  groupExpenseId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetAlertEventDTO {
  budgetId: string;
  categoryId: string | null;
  label: string;
  level: Exclude<BudgetAlertLevel, 'none'>;
  percentUsed: number;
  spentMinor: number;
  limitMinor: number;
  emailSent: boolean;
}

export interface ExpenseMutationResult {
  expense: ExpenseDTO;
  budgetAlerts: BudgetAlertEventDTO[];
}

export interface BudgetWithProgressDTO {
  id: string;
  userId: string;
  categoryId: string | null;
  label: string;
  period: BudgetPeriod;
  amount: number;
  alertThreshold: number;
  spentMinor: number;
  remainingMinor: number;
  overBudgetMinor: number;
  percentUsed: number;
  status: BudgetAlertLevel;
  monthKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetsOverviewResponse {
  monthKey: string;
  currency: CurrencyCode;
  budgets: BudgetWithProgressDTO[];
  totalBudgetedMinor: number;
  totalSpentMinor: number;
}

export interface TopExpenseCategorySummary {
  categoryId: string;
  categoryName: string;
  totalMinor: number;
  count: number;
  sharePercent: number;
}

export interface BiggestExpenseSummary {
  id: string;
  merchant: string;
  amountMinor: number;
  date: string;
  categoryId: string;
  categoryName: string;
}

export interface ExpenseSummaryResponse {
  monthKey: string;
  currency: CurrencyCode;
  todayMinor: number;
  weekMinor: number;
  monthMinor: number;
  monthCount: number;
  dailyAverageMinor: number;
  biggestExpense: BiggestExpenseSummary | null;
  topCategories: TopExpenseCategorySummary[];
  recurringMonthlyMinor: number;
  recurringActiveCount: number;
}

export interface SubscriptionItemDTO {
  id: string;
  merchant: string;
  amountMinor: number;
  normalizedMonthlyMinor: number;
  currency: CurrencyCode;
  accountId: string;
  categoryId: string;
  paymentMethod: PaymentMethod;
  frequency: RecurrenceFrequency;
  interval: number;
  nextDueDate: string | null;
  endDate: string | null;
}

export interface SubscriptionsOverviewResponse {
  currency: CurrencyCode;
  monthlyTotalMinor: number;
  activeCount: number;
  items: SubscriptionItemDTO[];
}

export interface CategorySuggestionDTO {
  merchant: string;
  categoryId: string | null;
  subCategoryId: string | null;
  categoryName: string | null;
  source: 'redis_cache' | 'history' | 'none';
}

export interface SmartParsedExpenseDTO {
  merchant: string;
  amountMinor: number;
  currency: CurrencyCode;
  date: string;
  paymentMethod: PaymentMethod;
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  notes: string;
  confidence: number;
  provider: 'gemini' | 'grok' | 'nvidia';
}

export interface BulkExpensesResult {
  action: 'delete' | 'changeCategory';
  affectedCount: number;
  ids: string[];
}

export interface CronRecurringExpenseResult {
  processedTemplates: number;
  createdOccurrences: number;
  skippedDuplicates: number;
  evaluatedAt: string;
}

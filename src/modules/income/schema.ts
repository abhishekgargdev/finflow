import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  INCOME_LIMITS,
  INCOME_SORT_FIELDS,
  INCOME_STATUSES,
  RECURRENCE_FREQUENCIES,
  type IncomeStatus,
  type RecurrenceFrequency,
} from '@/constants/income';

const objectIdRegex = /^[a-f0-9]{24}$/i;

export const incomeObjectIdSchema = z
  .string()
  .trim()
  .regex(objectIdRegex, 'Must be a valid identifier');

export const incomeStatusSchema = z.enum(INCOME_STATUSES);
export const recurrenceFrequencySchema = z.enum(RECURRENCE_FREQUENCIES);
export const incomeCurrencySchema = z.enum(SUPPORTED_CURRENCY_CODES);

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url('Attachment URL must be a valid URL')
  .max(2048, 'Attachment URL is too long')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Attachment URL must use http or https protocol' },
  );

export const incomeAttachmentSchema = z.object({
  name: z.string().trim().min(1, 'Attachment name is required').max(140),
  url: safeHttpUrlSchema,
  mimeType: z.string().trim().max(100).optional(),
  sizeBytes: z.number().int().nonnegative().max(25 * 1024 * 1024).optional(),
});

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Must be a valid ISO date string',
  });

const incomeDateNotTooFarAhead = (value: string): boolean => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  const maxDate = new Date();
  maxDate.setUTCDate(maxDate.getUTCDate() + INCOME_LIMITS.MAX_FUTURE_DAYS);
  maxDate.setUTCHours(23, 59, 59, 999);
  return parsed.getTime() <= maxDate.getTime();
};

export const recurrenceRuleSchema = z
  .object({
    frequency: recurrenceFrequencySchema,
    interval: z
      .number({ error: 'Interval must be a positive whole number' })
      .int('Interval must be a whole number')
      .min(1, 'Interval must be at least 1')
      .max(INCOME_LIMITS.MAX_RECURRENCE_INTERVAL, 'Interval cannot exceed 365'),
    startDate: isoDateStringSchema,
    endDate: isoDateStringSchema.nullable().optional().default(null),
    nextRunAt: isoDateStringSchema.nullable().optional(),
  })
  .superRefine((rule, ctx) => {
    if (rule.endDate) {
      const start = new Date(rule.startDate).getTime();
      const end = new Date(rule.endDate).getTime();
      if (end < start) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'End date must be on or after the start date',
        });
      }
    }
  });

const normalizedTagsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(INCOME_LIMITS.MAX_TAGS, `Maximum ${INCOME_LIMITS.MAX_TAGS} tags allowed`)
  .transform((tags) => Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean))));

export const createIncomeSchema = z
  .object({
    accountId: incomeObjectIdSchema,
    categoryId: incomeObjectIdSchema,
    /** Positive integer minor units (e.g. paise/cents). */
    amount: z
      .number({ error: 'Amount must be a positive integer in minor units' })
      .int('Amount must be stored as integer minor units')
      .positive('Income amount must be greater than zero')
      .max(1_000_000_000_000, 'Amount exceeds supported limit'),
    currency: incomeCurrencySchema.optional(),
    date: isoDateStringSchema.refine(incomeDateNotTooFarAhead, {
      message: 'Income date cannot be more than 1 year ahead',
    }),
    title: z
      .string()
      .trim()
      .min(
        INCOME_LIMITS.MIN_TITLE_LENGTH,
        `Source/title must be at least ${INCOME_LIMITS.MIN_TITLE_LENGTH} characters`,
      )
      .max(
        INCOME_LIMITS.MAX_TITLE_LENGTH,
        `Source/title cannot exceed ${INCOME_LIMITS.MAX_TITLE_LENGTH} characters`,
      ),
    notes: z
      .string()
      .trim()
      .max(INCOME_LIMITS.MAX_NOTES_LENGTH, 'Notes cannot exceed 1000 characters')
      .optional()
      .default(''),
    tags: normalizedTagsSchema.optional().default([]),
    attachments: z
      .array(incomeAttachmentSchema)
      .max(INCOME_LIMITS.MAX_ATTACHMENTS, `Maximum ${INCOME_LIMITS.MAX_ATTACHMENTS} attachments`)
      .optional()
      .default([]),
    isRecurring: z.boolean().optional().default(false),
    recurrenceRule: recurrenceRuleSchema.nullable().optional().default(null),
    status: incomeStatusSchema.optional().default('received'),
  })
  .superRefine((data, ctx) => {
    if (data.isRecurring && !data.recurrenceRule) {
      ctx.addIssue({
        code: 'custom',
        path: ['recurrenceRule'],
        message: 'Recurrence rule is required when recurring income is enabled',
      });
    }
  });

export const updateIncomeSchema = z
  .object({
    accountId: incomeObjectIdSchema.optional(),
    categoryId: incomeObjectIdSchema.optional(),
    amount: z
      .number()
      .int('Amount must be stored as integer minor units')
      .positive('Income amount must be greater than zero')
      .max(1_000_000_000_000)
      .optional(),
    currency: incomeCurrencySchema.optional(),
    date: isoDateStringSchema
      .refine(incomeDateNotTooFarAhead, {
        message: 'Income date cannot be more than 1 year ahead',
      })
      .optional(),
    title: z
      .string()
      .trim()
      .min(INCOME_LIMITS.MIN_TITLE_LENGTH)
      .max(INCOME_LIMITS.MAX_TITLE_LENGTH)
      .optional(),
    notes: z.string().trim().max(INCOME_LIMITS.MAX_NOTES_LENGTH).optional(),
    tags: normalizedTagsSchema.optional(),
    attachments: z.array(incomeAttachmentSchema).max(INCOME_LIMITS.MAX_ATTACHMENTS).optional(),
    isRecurring: z.boolean().optional(),
    recurrenceRule: recurrenceRuleSchema.nullable().optional(),
    status: incomeStatusSchema.optional(),
    restore: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

const optionalBooleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1')
  .optional();

export const listIncomeQuerySchema = z
  .object({
    from: isoDateStringSchema.optional(),
    to: isoDateStringSchema.optional(),
    accountId: incomeObjectIdSchema.optional(),
    categoryId: incomeObjectIdSchema.optional(),
    tag: z.string().trim().min(1).max(40).optional(),
    status: incomeStatusSchema.optional(),
    isRecurring: optionalBooleanQuery,
    minAmount: z.coerce.number().int().nonnegative().optional(),
    maxAmount: z.coerce.number().int().nonnegative().optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(INCOME_SORT_FIELDS).optional().default('date'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  })
  .superRefine((query, ctx) => {
    if (
      query.minAmount !== undefined &&
      query.maxAmount !== undefined &&
      query.minAmount > query.maxAmount
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAmount'],
        message: 'Max amount must be greater than or equal to min amount',
      });
    }
  });

const bulkIdsSchema = z
  .array(incomeObjectIdSchema)
  .min(1, 'Select at least one income record')
  .max(INCOME_LIMITS.MAX_BULK_IDS, `Maximum ${INCOME_LIMITS.MAX_BULK_IDS} records per bulk action`)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Duplicate record IDs are not allowed',
  });

export const bulkIncomeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('delete'),
    ids: bulkIdsSchema,
  }),
  z.object({
    action: z.literal('change_category'),
    ids: bulkIdsSchema,
    categoryId: incomeObjectIdSchema,
  }),
]);

export const incomeSummaryQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must follow YYYY-MM format')
    .optional(),
});

export type CreateIncomeInput = z.infer<typeof createIncomeSchema>;
export type UpdateIncomeInput = z.infer<typeof updateIncomeSchema>;
export type ListIncomeQuery = z.infer<typeof listIncomeQuerySchema>;
export type BulkIncomeInput = z.infer<typeof bulkIncomeSchema>;
export type IncomeSummaryQuery = z.infer<typeof incomeSummaryQuerySchema>;

export interface IncomeAttachmentDTO {
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface IncomeRecurrenceRuleDTO {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunAt: string | null;
}

export interface IncomeDTO {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  title: string;
  notes: string;
  tags: string[];
  attachments: IncomeAttachmentDTO[];
  isRecurring: boolean;
  recurrenceRule: IncomeRecurrenceRuleDTO | null;
  recurrenceParentId: string | null;
  status: IncomeStatus;
  createdAt: string;
  updatedAt: string;
}

export interface IncomeSparklinePoint {
  monthKey: string;
  label: string;
  totalMinor: number;
  count: number;
}

export interface IncomeTopSource {
  title: string;
  totalMinor: number;
  count: number;
}

export interface IncomeSummaryResponse {
  monthKey: string;
  currency: CurrencyCode;
  thisMonthMinor: number;
  lastMonthMinor: number;
  changePercent: number;
  thisMonthCount: number;
  recurringActiveCount: number;
  topSource: IncomeTopSource | null;
  sparkline: IncomeSparklinePoint[];
}

export interface BulkIncomeResult {
  action: 'delete' | 'change_category';
  affectedCount: number;
  ids: string[];
}

export interface CronRecurringResult {
  processedTemplates: number;
  createdOccurrences: number;
  skippedDuplicates: number;
  executedAt: string;
}

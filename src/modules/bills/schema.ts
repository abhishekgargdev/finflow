import { z } from 'zod';
import {
  BILL_AMOUNT_MODES,
  BILL_FREQUENCIES,
  BILL_LIMITS,
  BILL_PAYMENT_STATUSES,
  BILL_STATUSES,
  BILL_TYPES,
  CALENDAR_EVENT_KINDS,
  type BillPaymentStatus,
  type BillStatus,
  type BillType,
  type CalendarEventKind,
} from '@/constants/bills';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO date string');

/**
 * Validates external bill/portal URLs strictly to http(s) to block javascript:/data: injection.
 */
export const safeExternalUrlSchema = z
  .string()
  .trim()
  .max(BILL_LIMITS.MAX_URL_LENGTH)
  .refine((val) => {
    if (!val) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'URL must start with https:// or http://');

export const billIdParamSchema = z.object({
  id: z.string().trim().min(12).max(64),
});

export const createBillSchema = z
  .object({
    name: z.string().trim().min(1, 'Bill name is required').max(BILL_LIMITS.MAX_NAME_LENGTH),
    type: z.enum(BILL_TYPES).default('utility'),
    amount: z
      .number()
      .int('Amount must be integer minor units')
      .positive('Amount must be greater than zero')
      .max(10_000_000_000),
    amountType: z.enum(BILL_AMOUNT_MODES).default('fixed'),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).default(DEFAULT_CURRENCY),
    frequency: z.enum(BILL_FREQUENCIES).default('monthly'),
    customIntervalDays: z
      .number()
      .int()
      .min(1)
      .max(BILL_LIMITS.MAX_CUSTOM_INTERVAL_DAYS)
      .nullable()
      .optional(),
    dueDay: z.number().int().min(1).max(31).nullable().optional(),
    dueDate: isoDateStringSchema.nullable().optional(),
    reminderDaysBefore: z
      .array(z.number().int().min(0).max(BILL_LIMITS.MAX_REMINDER_DAYS))
      .max(BILL_LIMITS.MAX_REMINDER_ENTRIES)
      .optional()
      .default([...BILL_LIMITS.DEFAULT_REMINDER_DAYS]),
    accountId: z.string().trim().min(1).max(64).nullable().optional(),
    categoryId: z.string().trim().min(1).max(64).nullable().optional(),
    autoPay: z.boolean().default(false),
    status: z.enum(BILL_STATUSES).default('active'),
    startDate: isoDateStringSchema.optional(),
    endDate: isoDateStringSchema.nullable().optional(),
    provider: z.string().trim().max(BILL_LIMITS.MAX_PROVIDER_LENGTH).default(''),
    notes: z.string().trim().max(BILL_LIMITS.MAX_NOTES_LENGTH).default(''),
    url: safeExternalUrlSchema.default(''),
  })
  .refine((data) => data.dueDay != null || Boolean(data.dueDate), {
    message: 'Provide either a due day (1–31) or a specific due date',
    path: ['dueDay'],
  })
  .refine(
    (data) =>
      data.frequency !== 'custom' ||
      (typeof data.customIntervalDays === 'number' && data.customIntervalDays >= 1),
    {
      message: 'Custom frequency requires an interval in days',
      path: ['customIntervalDays'],
    },
  );

export const updateBillSchema = z
  .object({
    name: z.string().trim().min(1).max(BILL_LIMITS.MAX_NAME_LENGTH).optional(),
    type: z.enum(BILL_TYPES).optional(),
    amount: z.number().int().positive().max(10_000_000_000).optional(),
    amountType: z.enum(BILL_AMOUNT_MODES).optional(),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
    frequency: z.enum(BILL_FREQUENCIES).optional(),
    customIntervalDays: z
      .number()
      .int()
      .min(1)
      .max(BILL_LIMITS.MAX_CUSTOM_INTERVAL_DAYS)
      .nullable()
      .optional(),
    dueDay: z.number().int().min(1).max(31).nullable().optional(),
    dueDate: isoDateStringSchema.nullable().optional(),
    reminderDaysBefore: z
      .array(z.number().int().min(0).max(BILL_LIMITS.MAX_REMINDER_DAYS))
      .max(BILL_LIMITS.MAX_REMINDER_ENTRIES)
      .optional(),
    accountId: z.string().trim().min(1).max(64).nullable().optional(),
    categoryId: z.string().trim().min(1).max(64).nullable().optional(),
    autoPay: z.boolean().optional(),
    status: z.enum(BILL_STATUSES).optional(),
    startDate: isoDateStringSchema.optional(),
    endDate: isoDateStringSchema.nullable().optional(),
    provider: z.string().trim().max(BILL_LIMITS.MAX_PROVIDER_LENGTH).optional(),
    notes: z.string().trim().max(BILL_LIMITS.MAX_NOTES_LENGTH).optional(),
    url: safeExternalUrlSchema.optional(),
    priceChangeNote: z.string().trim().max(240).optional(),
    restore: z.boolean().optional(),
  })
  .strict();

export const billsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(BILL_LIMITS.MAX_PAGE_SIZE)
    .default(BILL_LIMITS.DEFAULT_PAGE_SIZE),
  type: z.enum(BILL_TYPES).optional(),
  status: z.enum(BILL_STATUSES).optional(),
  frequency: z.enum(BILL_FREQUENCIES).optional(),
  dueFilter: z.enum(['all', 'overdue', 'due_soon', 'subscriptions']).default('all'),
  search: z.string().trim().max(120).optional(),
  sortBy: z.enum(['nextDue', 'amount', 'name', 'createdAt']).default('nextDue'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

export const payBillSchema = z.object({
  dueDate: isoDateStringSchema.optional(),
  paidDate: isoDateStringSchema.optional(),
  amount: z.number().int().positive().max(10_000_000_000).optional(),
  accountId: z.string().trim().min(1).max(64).optional(),
  categoryId: z.string().trim().min(1).max(64).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const skipOrSnoozeBillSchema = z
  .object({
    action: z.enum(['skip', 'snooze']).default('skip'),
    dueDate: isoDateStringSchema.optional(),
    snoozeDays: z.number().int().min(1).max(BILL_LIMITS.MAX_SNOOZE_DAYS).optional(),
    snoozeUntil: isoDateStringSchema.optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .refine(
    (data) =>
      data.action === 'skip' ||
      typeof data.snoozeDays === 'number' ||
      Boolean(data.snoozeUntil),
    {
      message: 'Snooze requires either snoozeDays (1–30) or snoozeUntil date',
      path: ['snoozeDays'],
    },
  );

export const calendarQuerySchema = z.object({
  from: isoDateStringSchema,
  to: isoDateStringSchema,
  kinds: z
    .string()
    .trim()
    .optional()
    .transform((raw) => {
      if (!raw) return undefined;
      const parts = raw
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is CalendarEventKind =>
          (CALENDAR_EVENT_KINDS as readonly string[]).includes(s),
        );
      return parts.length > 0 ? parts : undefined;
    }),
});

export const rescheduleCalendarEventSchema = z.object({
  billId: z.string().trim().min(12).max(64),
  originalDueDate: isoDateStringSchema,
  newDueDate: isoDateStringSchema,
  notes: z.string().trim().max(240).optional(),
});

export const billsInsightsQuerySchema = z.object({
  includeAi: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type CreateBillInput = z.infer<typeof createBillSchema>;
export type UpdateBillInput = z.infer<typeof updateBillSchema>;
export type BillsQueryInput = z.infer<typeof billsQuerySchema>;
export type PayBillInput = z.infer<typeof payBillSchema>;
export type SkipOrSnoozeBillInput = z.infer<typeof skipOrSnoozeBillSchema>;
export type CalendarQueryInput = z.infer<typeof calendarQuerySchema>;
export type RescheduleCalendarEventInput = z.infer<typeof rescheduleCalendarEventSchema>;

export interface PriceChangeEntryDTO {
  previousAmount: number;
  newAmount: number;
  deltaMinor: number;
  deltaPercent: number;
  changedAt: string;
  note: string;
}

export interface BillPaymentDTO {
  id: string;
  billId: string;
  dueDate: string;
  dueDateKey: string;
  paidDate: string | null;
  amount: number;
  currency: CurrencyCode;
  expenseId: string | null;
  status: BillPaymentStatus;
  snoozedUntil: string | null;
  notes: string;
  createdAt: string;
}

export interface BillDTO {
  id: string;
  name: string;
  type: BillType;
  amount: number;
  amountType: 'fixed' | 'estimated';
  currency: CurrencyCode;
  frequency: 'monthly' | 'quarterly' | 'yearly' | 'custom';
  customIntervalDays: number | null;
  dueDay: number | null;
  dueDate: string | null;
  reminderDaysBefore: number[];
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  autoPay: boolean;
  status: BillStatus;
  startDate: string;
  endDate: string | null;
  provider: string;
  notes: string;
  url: string;
  priceHistory: PriceChangeEntryDTO[];
  monthlyEquivalentMinor: number;
  yearlyEquivalentMinor: number;
  nextDueDate: string | null;
  daysUntilDue: number | null;
  currentCycleStatus: BillPaymentStatus;
  snoozedUntil: string | null;
  recentPayments: BillPaymentDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface BillsSummaryDTO {
  currency: CurrencyCode;
  activeCount: number;
  subscriptionCount: number;
  overdueCount: number;
  dueSoonCount: number;
  totalMonthlyBillsMinor: number;
  totalMonthlySubscriptionsMinor: number;
  totalYearlySubscriptionsMinor: number;
  upcoming30DaysMinor: number;
}

export interface BillsListResponseDTO {
  items: BillDTO[];
  summary: BillsSummaryDTO;
  dueTimeline: Array<{
    billId: string;
    name: string;
    provider: string;
    type: BillType;
    amount: number;
    currency: CurrencyCode;
    dueDate: string;
    daysUntilDue: number;
    status: BillPaymentStatus;
    autoPay: boolean;
  }>;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DetectedSubscriptionSuggestionDTO {
  merchant: string;
  normalizedMerchant: string;
  estimatedAmountMinor: number;
  currency: CurrencyCode;
  detectedFrequency: 'monthly' | 'quarterly' | 'yearly';
  suggestedDueDay: number;
  occurrencesCount: number;
  lastChargedAt: string;
  accountId: string | null;
  categoryId: string | null;
  confidence: 'high' | 'medium';
}

export interface UnusedSubscriptionHintDTO {
  billId: string;
  name: string;
  provider: string;
  monthlyMinor: number;
  yearlyMinor: number;
  currency: CurrencyCode;
  reason: string;
  suggestedAction: string;
  source: 'deterministic' | 'ai';
}

export interface BillsInsightsDTO {
  suggestions: DetectedSubscriptionSuggestionDTO[];
  unusedHints: UnusedSubscriptionHintDTO[];
  aiProvider: string | null;
  disclaimer: string;
}

export interface CalendarEventDTO {
  id: string;
  sourceId: string;
  kind: CalendarEventKind;
  title: string;
  subtitle: string;
  date: string; // YYYY-MM-DD (UTC)
  originalDate: string; // YYYY-MM-DD (before any one-off override)
  amountMinor: number;
  currency: CurrencyCode;
  direction: 'outflow' | 'inflow';
  status: 'upcoming' | 'paid' | 'overdue' | 'skipped' | 'scheduled';
  autoPay: boolean;
  draggable: boolean;
  isRescheduled: boolean;
  link: string;
  metadata: {
    billId?: string;
    billType?: BillType;
    accountId?: string | null;
    accountName?: string | null;
    categoryName?: string | null;
    provider?: string;
    url?: string;
    loanId?: string;
    holdingId?: string;
    incomeId?: string;
    notes?: string;
  };
}

export interface CalendarResponseDTO {
  from: string;
  to: string;
  currency: CurrencyCode;
  events: CalendarEventDTO[];
  totals: {
    totalOutflowMinor: number;
    totalInflowMinor: number;
    netCashflowMinor: number;
    overdueCount: number;
    billCount: number;
    eventCount: number;
  };
}

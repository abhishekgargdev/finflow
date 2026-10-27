import { z } from 'zod';
import {
  ALL_REPORT_TYPES,
  PREBUILT_REPORT_TYPES,
  REPORT_CHART_TYPES,
  REPORT_COMPARE_MODES,
  REPORT_DATA_SOURCES,
  REPORT_DATE_PRESETS,
  REPORT_EXPORT_FORMATS,
  REPORT_GROUP_BY_OPTIONS,
  REPORT_LIMITS,
  REPORT_METRIC_OPTIONS,
  REPORT_SCHEDULE_FREQUENCIES,
} from '@/constants/reports';
import type { CurrencyCode } from '@/constants/currencies';

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO date string');

const csvStringListSchema = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (!value) return [] as string[];
    const items = Array.isArray(value) ? value : value.split(',');
    return items
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && item.length <= 64)
      .slice(0, 50);
  });

const optionalMinorIntSchema = z
  .union([z.number(), z.string()])
  .optional()
  .transform((value) => {
    if (value === undefined || value === null || value === '') return undefined;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
  })
  .pipe(z.number().int().min(0).max(1_000_000_000_000).optional());

export const reportFiltersSchema = z.object({
  accountIds: z.array(z.string().trim().min(1).max(64)).max(50).default([]),
  categoryIds: z.array(z.string().trim().min(1).max(64)).max(50).default([]),
  tags: z.array(z.string().trim().min(1).max(48)).max(30).default([]),
  deductibleCategoryIds: z.array(z.string().trim().min(1).max(64)).max(50).default([]),
  minAmountMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  maxAmountMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  search: z.string().trim().max(120).optional(),
});

export type ReportFiltersInput = z.infer<typeof reportFiltersSchema>;

export const reportConfigSchema = z.object({
  datePreset: z.enum(REPORT_DATE_PRESETS).default('this_month'),
  from: isoDateStringSchema.optional(),
  to: isoDateStringSchema.optional(),
  financialYearStart: z.number().int().min(2000).max(2100).optional(),
  compare: z.enum(REPORT_COMPARE_MODES).default('none'),
  groupBy: z.enum(REPORT_GROUP_BY_OPTIONS).default('month'),
  metric: z.enum(REPORT_METRIC_OPTIONS).default('sum'),
  dataSource: z.enum(REPORT_DATA_SOURCES).default('expenses'),
  chartType: z.enum(REPORT_CHART_TYPES).default('bar'),
  filters: reportFiltersSchema.default({
    accountIds: [],
    categoryIds: [],
    tags: [],
    deductibleCategoryIds: [],
  }),
});

export type ReportConfigInput = z.infer<typeof reportConfigSchema>;

export const reportTypeParamSchema = z.object({
  type: z.enum(ALL_REPORT_TYPES),
});

export const prebuiltReportTypeSchema = z.enum(PREBUILT_REPORT_TYPES);

export const reportRunQuerySchema = z.object({
  datePreset: z.enum(REPORT_DATE_PRESETS).optional(),
  from: isoDateStringSchema.optional(),
  to: isoDateStringSchema.optional(),
  financialYearStart: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => (v === undefined || v === '' ? undefined : Number(v)))
    .pipe(z.number().int().min(2000).max(2100).optional()),
  compare: z.enum(REPORT_COMPARE_MODES).optional().default('none'),
  groupBy: z.enum(REPORT_GROUP_BY_OPTIONS).optional(),
  metric: z.enum(REPORT_METRIC_OPTIONS).optional(),
  dataSource: z.enum(REPORT_DATA_SOURCES).optional(),
  chartType: z.enum(REPORT_CHART_TYPES).optional(),
  accountIds: csvStringListSchema,
  categoryIds: csvStringListSchema,
  tags: csvStringListSchema,
  deductibleCategoryIds: csvStringListSchema,
  minAmountMinor: optionalMinorIntSchema,
  maxAmountMinor: optionalMinorIntSchema,
  search: z.string().trim().max(120).optional(),
  savedReportId: z.string().trim().max(64).optional(),
});

export type ReportRunQueryInput = z.infer<typeof reportRunQuerySchema>;

export const createSavedReportSchema = z.object({
  name: z.string().trim().min(2, 'Report name must be at least 2 characters').max(REPORT_LIMITS.MAX_NAME_LENGTH),
  description: z.string().trim().max(REPORT_LIMITS.MAX_DESCRIPTION_LENGTH).default(''),
  reportType: z.enum(ALL_REPORT_TYPES).default('custom'),
  config: reportConfigSchema,
  isPinned: z.boolean().default(false),
});

export type CreateSavedReportInput = z.infer<typeof createSavedReportSchema>;

export const updateSavedReportSchema = z.object({
  name: z.string().trim().min(2).max(REPORT_LIMITS.MAX_NAME_LENGTH).optional(),
  description: z.string().trim().max(REPORT_LIMITS.MAX_DESCRIPTION_LENGTH).optional(),
  reportType: z.enum(ALL_REPORT_TYPES).optional(),
  config: reportConfigSchema.optional(),
  isPinned: z.boolean().optional(),
});

export type UpdateSavedReportInput = z.infer<typeof updateSavedReportSchema>;

export const listSavedReportsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(24),
  search: z.string().trim().max(100).optional(),
  reportType: z.enum(ALL_REPORT_TYPES).optional(),
});

export type ListSavedReportsQuery = z.infer<typeof listSavedReportsQuerySchema>;

export const safeChartPngDataUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      value.startsWith('data:image/png;base64,') &&
      value.length <= Math.ceil((REPORT_LIMITS.MAX_CHART_IMAGE_BYTES * 4) / 3) + 64,
    'Chart image must be a valid PNG data URL under 1.5 MB',
  );

export const exportReportSchema = z.object({
  reportType: z.enum(ALL_REPORT_TYPES),
  savedReportId: z.string().trim().max(64).optional(),
  format: z.enum(REPORT_EXPORT_FORMATS),
  title: z.string().trim().min(1).max(REPORT_LIMITS.MAX_NAME_LENGTH).optional(),
  config: reportConfigSchema.optional(),
  chartImageDataUrl: safeChartPngDataUrlSchema.optional(),
});

export type ExportReportInput = z.infer<typeof exportReportSchema>;

export const createScheduleSchema = z.object({
  name: z.string().trim().min(2).max(REPORT_LIMITS.MAX_NAME_LENGTH),
  reportType: z.enum(ALL_REPORT_TYPES),
  savedReportId: z.string().trim().max(64).nullable().optional(),
  frequency: z.enum(REPORT_SCHEDULE_FREQUENCIES),
  dayOfWeek: z.number().int().min(0).max(6).default(1),
  dayOfMonth: z.number().int().min(1).max(28).default(1),
  recipientEmail: z.string().trim().email().max(160).optional(),
  config: reportConfigSchema.optional(),
  active: z.boolean().default(true),
});

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

export const updateScheduleSchema = z.object({
  name: z.string().trim().min(2).max(REPORT_LIMITS.MAX_NAME_LENGTH).optional(),
  frequency: z.enum(REPORT_SCHEDULE_FREQUENCIES).optional(),
  dayOfWeek: z.number().int().min(0).max(6).optional(),
  dayOfMonth: z.number().int().min(1).max(28).optional(),
  recipientEmail: z.string().trim().email().max(160).optional(),
  config: reportConfigSchema.optional(),
  active: z.boolean().optional(),
});

export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;

export const createShareLinkSchema = z.object({
  title: z.string().trim().min(2).max(REPORT_LIMITS.MAX_NAME_LENGTH),
  reportType: z.enum(ALL_REPORT_TYPES),
  savedReportId: z.string().trim().max(64).optional(),
  config: reportConfigSchema.optional(),
  expiresInHours: z
    .number()
    .int()
    .min(REPORT_LIMITS.MIN_SHARE_EXPIRY_HOURS)
    .max(REPORT_LIMITS.MAX_SHARE_EXPIRY_HOURS)
    .default(REPORT_LIMITS.DEFAULT_SHARE_EXPIRY_HOURS),
});

export type CreateShareLinkInput = z.infer<typeof createShareLinkSchema>;

// ---------------------------------------------------------------------------
// Response DTOs
// ---------------------------------------------------------------------------

export interface ReportKpiDTO {
  id: string;
  label: string;
  valueMinor?: number;
  numericValue?: number;
  unit: 'money' | 'percent' | 'count';
  tone?: 'neutral' | 'positive' | 'negative' | 'accent';
  previousValueMinor?: number | null;
  previousNumericValue?: number | null;
  deltaMinor?: number | null;
  deltaPercent?: number | null;
  helperText?: string;
}

export interface ReportSeriesPointDTO {
  key: string;
  label: string;
  primaryMinor: number;
  secondaryMinor?: number;
  netMinor?: number;
  compareMinor?: number;
  count: number;
  averageMinor: number;
  sharePercent?: number;
  tone?: string;
}

export interface ReportTableColumnDTO {
  key: string;
  label: string;
  align: 'left' | 'right';
  format: 'text' | 'money' | 'percent' | 'count' | 'date';
}

export type ReportTableRowDTO = Record<string, string | number | boolean | null>;

export interface ReportTaxBreakdownDTO {
  financialYearLabel: string;
  financialYearStart: number;
  grossIncomeMinor: number;
  salaryAndEarnedMinor: number;
  interestIncomeMinor: number;
  dividendIncomeMinor: number;
  otherIncomeMinor: number;
  deductibleTotalMinor: number;
  estimatedTaxableSurplusMinor: number;
  deductibleCategoryIds: string[];
  availableExpenseCategories: Array<{
    id: string;
    name: string;
    totalMinor: number;
    isFlaggedDeductible: boolean;
  }>;
  incomeBySource: Array<{
    source: string;
    categoryName: string;
    amountMinor: number;
    count: number;
  }>;
}

export interface ReportResultDTO {
  reportType: z.infer<typeof reportTypeParamSchema>['type'];
  title: string;
  subtitle: string;
  currency: CurrencyCode;
  generatedAt: string;
  period: {
    from: string;
    to: string;
    label: string;
    preset: z.infer<typeof reportConfigSchema>['datePreset'];
    chunkCount: number;
  };
  compare: {
    mode: z.infer<typeof reportConfigSchema>['compare'];
    from: string | null;
    to: string | null;
    label: string | null;
  };
  chartType: z.infer<typeof reportConfigSchema>['chartType'];
  groupBy: z.infer<typeof reportConfigSchema>['groupBy'];
  metric: z.infer<typeof reportConfigSchema>['metric'];
  dataSource: z.infer<typeof reportConfigSchema>['dataSource'];
  kpis: ReportKpiDTO[];
  series: ReportSeriesPointDTO[];
  seriesLabels: {
    primary: string;
    secondary?: string;
    net?: string;
    compare?: string;
  };
  columns: ReportTableColumnDTO[];
  rows: ReportTableRowDTO[];
  taxBreakdown?: ReportTaxBreakdownDTO;
  filterOptions: {
    accounts: Array<{ id: string; name: string; type: string }>;
    categories: Array<{ id: string; name: string; type: string }>;
    tags: string[];
  };
  cached: boolean;
  disclaimer: string;
}

export interface SavedReportDTO {
  id: string;
  name: string;
  description: string;
  reportType: z.infer<typeof reportTypeParamSchema>['type'];
  config: ReportConfigInput;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportScheduleDTO {
  id: string;
  name: string;
  reportType: z.infer<typeof reportTypeParamSchema>['type'];
  savedReportId: string | null;
  frequency: z.infer<typeof createScheduleSchema>['frequency'];
  dayOfWeek: number;
  dayOfMonth: number;
  recipientEmail: string;
  config: ReportConfigInput;
  active: boolean;
  lastRunAt: string | null;
  nextRunAt: string;
  lastStatus: 'pending' | 'sent' | 'failed';
  createdAt: string;
}

export interface ReportShareLinkDTO {
  id: string;
  title: string;
  reportType: z.infer<typeof reportTypeParamSchema>['type'];
  shareUrl: string;
  expiresAt: string;
  revokedAt: string | null;
  viewCount: number;
  createdAt: string;
}

import { z } from 'zod';
import { ACCOUNT_TYPES } from '@/constants/accounts';
import { CATEGORY_COLOR_KEYS, CATEGORY_ICON_KEYS, CATEGORY_TYPES } from '@/constants/categories';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { PAYMENT_METHODS } from '@/constants/expenses';
import {
  DUPLICATE_STRATEGIES,
  EXPORT_ENTITY_TYPES,
  EXPORT_FORMATS,
  IMPORT_ENTITY_TYPES,
  IMPORT_JOB_STATUSES,
  IMPORT_LIMITS,
  RESTORE_MODES,
  TEMPLATE_TYPES,
  UNKNOWN_RESOLUTION_ACTIONS,
} from '@/constants/import-export';
import { INCOME_STATUSES, RECURRENCE_FREQUENCIES } from '@/constants/income';
import { ASSET_TYPES, COMPOUNDING_FREQUENCIES, SIP_FREQUENCIES } from '@/constants/investments';
import {
  LOAN_DIRECTIONS,
  LOAN_EMI_FREQUENCIES,
  LOAN_INTEREST_TYPES,
  LOAN_STATUSES,
} from '@/constants/loans';

export const importEntityTypeSchema = z.enum(IMPORT_ENTITY_TYPES);
export const templateTypeSchema = z.enum(TEMPLATE_TYPES);
export const exportEntityTypeSchema = z.enum(EXPORT_ENTITY_TYPES);
export const exportFormatSchema = z.enum(EXPORT_FORMATS);
export const duplicateStrategySchema = z.enum(DUPLICATE_STRATEGIES);
export const unknownResolutionActionSchema = z.enum(UNKNOWN_RESOLUTION_ACTIONS);
export const restoreModeSchema = z.enum(RESTORE_MODES);
export const importJobStatusSchema = z.enum(IMPORT_JOB_STATUSES);

const isoDateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Invalid calendar date');

const currencyCodeSchema = z.enum(SUPPORTED_CURRENCY_CODES).default(DEFAULT_CURRENCY);

const positiveMinorSchema = z
  .number()
  .int('Amount must be integer minor units')
  .positive('Amount must be greater than zero')
  .max(1_000_000_000_000, 'Amount exceeds safe limit');

const nonNegativeMinorSchema = z
  .number()
  .int('Amount must be integer minor units')
  .min(0, 'Amount cannot be negative')
  .max(1_000_000_000_000, 'Amount exceeds safe limit');

const signedMinorSchema = z
  .number()
  .int('Balance must be integer minor units')
  .min(-1_000_000_000_000, 'Balance below safe limit')
  .max(1_000_000_000_000, 'Balance exceeds safe limit');

// ---------------------------------------------------------------------------
// Normalized row validation schemas (post-mapping & post-parsing)
// ---------------------------------------------------------------------------

export const normalizedIncomeRowSchema = z.object({
  date: isoDateStringSchema,
  title: z.string().trim().min(1, 'Source / Title is required').max(120, 'Max 120 characters'),
  amountMinor: positiveMinorSchema,
  currency: currencyCodeSchema,
  accountName: z.string().trim().min(1, 'Account is required').max(60, 'Max 60 characters'),
  categoryName: z.string().trim().min(1, 'Category is required').max(48, 'Max 48 characters'),
  status: z.enum(INCOME_STATUSES).default('received'),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
  notes: z.string().trim().max(1000).default(''),
  isRecurring: z.boolean().default(false),
  recurrenceFrequency: z.enum(RECURRENCE_FREQUENCIES).nullable().default(null),
});

export const normalizedExpenseRowSchema = z.object({
  date: isoDateStringSchema,
  merchant: z.string().trim().min(1, 'Merchant is required').max(120, 'Max 120 characters'),
  amountMinor: positiveMinorSchema,
  currency: currencyCodeSchema,
  accountName: z.string().trim().min(1, 'Account is required').max(60, 'Max 60 characters'),
  categoryName: z.string().trim().min(1, 'Category is required').max(48, 'Max 48 characters'),
  subCategoryName: z.string().trim().max(48).nullable().default(null),
  paymentMethod: z.enum(PAYMENT_METHODS).default('upi'),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
  notes: z.string().trim().max(1000).default(''),
  isRecurring: z.boolean().default(false),
  recurrenceFrequency: z.enum(RECURRENCE_FREQUENCIES).nullable().default(null),
});

export const normalizedAccountRowSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(60, 'Max 60 characters'),
  type: z.enum(ACCOUNT_TYPES),
  currency: currencyCodeSchema,
  openingBalanceMinor: signedMinorSchema,
  bankName: z.string().trim().max(60).nullable().default(null),
  last4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Last 4 must be exactly 4 digits')
    .nullable()
    .default(null),
  creditLimitMinor: nonNegativeMinorSchema.nullable().default(null),
  minimumBalanceMinor: nonNegativeMinorSchema.nullable().default(null),
  billingDay: z.number().int().min(1).max(31).nullable().default(null),
  dueDay: z.number().int().min(1).max(31).nullable().default(null),
  isArchived: z.boolean().default(false),
});

export const normalizedCategoryRowSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(48, 'Max 48 characters'),
  type: z.enum(CATEGORY_TYPES),
  budgetMinor: nonNegativeMinorSchema.nullable().default(null),
  icon: z.enum(CATEGORY_ICON_KEYS).default('folder'),
  color: z.enum(CATEGORY_COLOR_KEYS).default('sky'),
  parentCategoryName: z.string().trim().max(48).nullable().default(null),
  isArchived: z.boolean().default(false),
});

export const normalizedBudgetRowSchema = z.object({
  categoryName: z.string().trim().max(48, 'Max 48 characters').nullable().default(null),
  period: z.enum(['monthly']).default('monthly'),
  amountMinor: positiveMinorSchema,
  alertThreshold: z.number().int().min(50).max(99).default(80),
});

export const normalizedLoanRowSchema = z.object({
  direction: z.enum(LOAN_DIRECTIONS),
  counterpartyName: z.string().trim().min(1, 'Counterparty name is required').max(100),
  principalMinor: positiveMinorSchema,
  currency: currencyCodeSchema,
  interestType: z.enum(LOAN_INTEREST_TYPES).default('none'),
  interestRate: z.number().min(0, 'Rate cannot be negative').max(200, 'Rate max 200%').default(0),
  startDate: isoDateStringSchema,
  dueDate: isoDateStringSchema.nullable().default(null),
  status: z.enum(LOAN_STATUSES).default('active'),
  counterpartyEmail: z.string().trim().email('Invalid email format').nullable().default(null),
  counterpartyPhone: z.string().trim().max(24).nullable().default(null),
  notes: z.string().trim().max(1000).default(''),
  emiAmountMinor: nonNegativeMinorSchema.nullable().default(null),
  emiFrequency: z.enum(LOAN_EMI_FREQUENCIES).nullable().default(null),
  totalInstallments: z.number().int().min(1).max(600).nullable().default(null),
  notifyCounterpartyOnOverdue: z.boolean().default(false),
});

export const normalizedInvestmentRowSchema = z.object({
  assetType: z.enum(ASSET_TYPES),
  symbol: z
    .string()
    .trim()
    .min(1, 'Symbol is required')
    .max(32)
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1, 'Holding name is required').max(140),
  exchange: z
    .string()
    .trim()
    .max(24)
    .default('')
    .transform((s) => s.toUpperCase()),
  quantity: z.number().positive('Quantity must be greater than zero').max(1_000_000_000),
  avgBuyPriceMinor: positiveMinorSchema,
  currency: currencyCodeSchema,
  accountName: z.string().trim().max(60).nullable().default(null),
  notes: z.string().trim().max(1000).default(''),
  annualRatePercent: z.number().min(0).max(50).nullable().default(null),
  startDate: isoDateStringSchema.nullable().default(null),
  maturityDate: isoDateStringSchema.nullable().default(null),
  compoundingFrequency: z.enum(COMPOUNDING_FREQUENCIES).nullable().default(null),
  monthlyInstallmentMinor: nonNegativeMinorSchema.nullable().default(null),
  sipAmountMinor: positiveMinorSchema.nullable().default(null),
  sipFrequency: z.enum(SIP_FREQUENCIES).nullable().default(null),
  sipDayOfMonth: z.number().int().min(1).max(28).nullable().default(null),
  sipActive: z.boolean().default(false),
  lossAlertThresholdPercent: z.number().min(0).max(100).nullable().default(null),
  autoPostIncome: z.boolean().default(false),
});

// ---------------------------------------------------------------------------
// API Request & Response Schemas
// ---------------------------------------------------------------------------

export const templateQuerySchema = z.object({
  type: templateTypeSchema.default('expenses'),
});

export const exportQuerySchema = z.object({
  type: exportEntityTypeSchema.default('expenses'),
  format: exportFormatSchema.default('xlsx'),
  from: isoDateStringSchema.optional(),
  to: isoDateStringSchema.optional(),
  accountId: z.string().trim().max(64).optional(),
  categoryId: z.string().trim().max(64).optional(),
});

export const rawImportRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  cells: z.record(z.string(), z.string()),
});

export const columnMappingSchema = z.record(z.string(), z.string().nullable());

export const unknownResolutionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  action: unknownResolutionActionSchema,
  targetId: z.string().trim().max(64).nullable().optional(),
});

export const validateImportSchema = z.object({
  targetType: importEntityTypeSchema,
  mapping: columnMappingSchema,
  rows: z
    .array(rawImportRowSchema)
    .min(1, 'At least one row is required')
    .max(IMPORT_LIMITS.MAX_ROWS),
  skippedRowNumbers: z.array(z.number().int().min(1)).default([]),
});

export const commitImportSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  fileType: z.enum(['xlsx', 'csv', 'json']),
  targetType: importEntityTypeSchema,
  mapping: columnMappingSchema,
  rows: z.array(rawImportRowSchema).min(1).max(IMPORT_LIMITS.MAX_ROWS),
  skippedRowNumbers: z.array(z.number().int().min(1)).default([]),
  duplicateStrategy: duplicateStrategySchema.default('skip'),
  accountResolutions: z.array(unknownResolutionSchema).default([]),
  categoryResolutions: z.array(unknownResolutionSchema).default([]),
  batchIndex: z.number().int().min(0).optional(),
  totalBatches: z.number().int().min(1).optional(),
});

export const aiReviewRequestSchema = z.object({
  targetType: importEntityTypeSchema,
  mapping: columnMappingSchema,
  rows: z.array(rawImportRowSchema).min(1).max(IMPORT_LIMITS.MAX_ROWS),
  useAi: z.boolean().default(true),
});

export const aiReviewSuggestionSchema = z.object({
  id: z.string().min(1),
  rowNumber: z.number().int().min(1),
  field: z.string().min(1),
  header: z.string().min(1),
  currentValue: z.string(),
  suggestedValue: z.string(),
  reason: z.string().min(1),
  confidence: z.enum(['high', 'medium', 'low']),
  source: z.enum(['ai', 'deterministic']),
});

export const errorReportRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  cells: z.record(z.string(), z.string()),
  errors: z.array(
    z.object({
      column: z.string(),
      message: z.string(),
    }),
  ),
});

export const errorReportRequestSchema = z.object({
  targetType: importEntityTypeSchema,
  fileName: z.string().trim().min(1).max(180).default('import-errors'),
  headers: z.array(z.string()).default([]),
  rows: z.array(errorReportRowSchema).min(1).max(IMPORT_LIMITS.MAX_ROWS),
});

export const listImportJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  targetType: z.enum([...IMPORT_ENTITY_TYPES, 'backup']).optional(),
  status: importJobStatusSchema.optional(),
});

// ---------------------------------------------------------------------------
// Full-Data JSON Backup & Restore Schema
// ---------------------------------------------------------------------------

export const jsonBackupDataSchema = z.object({
  accounts: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  transfers: z.array(z.record(z.string(), z.unknown())).max(10_000).default([]),
  balanceAdjustments: z.array(z.record(z.string(), z.unknown())).max(5_000).default([]),
  categories: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  tags: z.array(z.record(z.string(), z.unknown())).max(1_000).default([]),
  income: z.array(z.record(z.string(), z.unknown())).max(10_000).default([]),
  expenses: z.array(z.record(z.string(), z.unknown())).max(10_000).default([]),
  budgets: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  bills: z.array(z.record(z.string(), z.unknown())).max(1_000).default([]),
  billPayments: z.array(z.record(z.string(), z.unknown())).max(10_000).default([]),
  loans: z.array(z.record(z.string(), z.unknown())).max(2_000).default([]),
  loanPayments: z.array(z.record(z.string(), z.unknown())).max(10_000).default([]),
  holdings: z.array(z.record(z.string(), z.unknown())).max(2_000).default([]),
  investmentTransactions: z.array(z.record(z.string(), z.unknown())).max(10_000).default([]),
  watchlist: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  assets: z.array(z.record(z.string(), z.unknown())).max(1_000).default([]),
  liabilities: z.array(z.record(z.string(), z.unknown())).max(1_000).default([]),
  netWorthSnapshots: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
  goals: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
});

export const jsonBackupEnvelopeSchema = z.object({
  schemaVersion: z.string().trim().min(1).max(20).default(IMPORT_LIMITS.BACKUP_SCHEMA_VERSION),
  app: z.string().trim().min(1).max(40).default('FinFlow'),
  module: z.string().trim().min(1).max(40).optional(),
  unitMode: z.enum(['minor', 'major']).optional(),
  exportedAt: z
    .string()
    .trim()
    .min(1)
    .default(() => new Date().toISOString()),
  currency: currencyCodeSchema.optional(),
  counts: z.record(z.string(), z.number().int().min(0)).optional(),
  data: jsonBackupDataSchema,
});

export const restoreBackupRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(180).default('finflow-backup.json'),
  mode: restoreModeSchema.default('merge'),
  unitMode: z.enum(['minor', 'major']).optional(),
  applyBalanceDeltas: z.boolean().optional(),
  backup: jsonBackupEnvelopeSchema,
});

// ---------------------------------------------------------------------------
// Exported DTO & Result Types
// ---------------------------------------------------------------------------

export type RawImportRow = z.infer<typeof rawImportRowSchema>;
export type ColumnMapping = z.infer<typeof columnMappingSchema>;
export type UnknownResolution = z.infer<typeof unknownResolutionSchema>;
export type ValidateImportInput = z.infer<typeof validateImportSchema>;
export type CommitImportInput = z.infer<typeof commitImportSchema>;
export type ExportQueryInput = z.infer<typeof exportQuerySchema>;
export type ErrorReportRequestInput = z.infer<typeof errorReportRequestSchema>;
export type ListImportJobsQuery = z.infer<typeof listImportJobsQuerySchema>;
export type JsonBackupEnvelope = z.infer<typeof jsonBackupEnvelopeSchema>;
export type RestoreBackupRequestInput = z.infer<typeof restoreBackupRequestSchema>;
export type AiReviewRequestInput = z.infer<typeof aiReviewRequestSchema>;
export type AiReviewSuggestion = z.infer<typeof aiReviewSuggestionSchema>;

export interface AiReviewResponseDTO {
  source: 'ai' | 'deterministic';
  provider?: string;
  model?: string;
  summary: string;
  checkedRows: number;
  suggestions: AiReviewSuggestion[];
}

export interface CellIssue {
  column: string;
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidatedImportRow {
  rowNumber: number;
  cells: Record<string, string>;
  mappedValues: Record<string, string>;
  status: 'valid' | 'warning' | 'error' | 'skipped';
  issues: CellIssue[];
  isDuplicate: boolean;
  duplicateMatchId: string | null;
  duplicateReason: string | null;
  duplicateKey: string | null;
  normalized: Record<string, unknown> | null;
}

export interface UnknownEntityItem {
  name: string;
  normalizedName: string;
  occurrences: number;
  rowNumbers: number[];
}

export interface ParseImportResponseDTO {
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'json';
  targetType: z.infer<typeof importEntityTypeSchema>;
  sheets: string[];
  selectedSheet: string;
  headers: string[];
  totalRows: number;
  suggestedMapping: ColumnMapping;
  rows: RawImportRow[];
  truncated: boolean;
  isMultiModule?: boolean;
  detectedModule?: z.infer<typeof importEntityTypeSchema> | null;
  moduleCounts?: Record<string, number>;
  unitMode?: 'minor' | 'major';
}

export interface ValidateImportResponseDTO {
  targetType: z.infer<typeof importEntityTypeSchema>;
  summary: {
    totalRows: number;
    validCount: number;
    warningCount: number;
    errorCount: number;
    skippedCount: number;
    duplicateCount: number;
  };
  rows: ValidatedImportRow[];
  unknownAccounts: UnknownEntityItem[];
  unknownCategories: UnknownEntityItem[];
  existingAccounts: Array<{ id: string; name: string; type: string; currency: string }>;
  existingCategories: Array<{ id: string; name: string; type: string }>;
}

export interface CommitImportResponseDTO {
  jobId: string;
  status: z.infer<typeof importJobStatusSchema>;
  counts: {
    total: number;
    imported: number;
    overwritten: number;
    skipped: number;
    failed: number;
    createdAccounts: number;
    createdCategories: number;
  };
  failedRows: Array<{
    rowNumber: number;
    cells: Record<string, string>;
    errors: Array<{ column: string; message: string }>;
  }>;
  batchCount: number;
}

export interface ImportJobDTO {
  id: string;
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'json';
  targetType: z.infer<typeof importEntityTypeSchema> | 'backup';
  status: z.infer<typeof importJobStatusSchema>;
  counts: {
    total: number;
    imported: number;
    overwritten: number;
    skipped: number;
    failed: number;
  };
  recordCount: number;
  createdAccountsCount: number;
  createdCategoriesCount: number;
  canUndo: boolean;
  undoneAt: string | null;
  createdAt: string;
}

export interface RestoreBackupResponseDTO {
  jobId: string;
  mode: z.infer<typeof restoreModeSchema>;
  unitMode?: 'minor' | 'major';
  counts: {
    accounts: number;
    transfers: number;
    balanceAdjustments: number;
    categories: number;
    tags: number;
    income: number;
    expenses: number;
    budgets: number;
    bills: number;
    billPayments: number;
    loans: number;
    loanPayments: number;
    holdings: number;
    investmentTransactions: number;
    watchlist: number;
    assets: number;
    liabilities: number;
    netWorthSnapshots: number;
    goals: number;
    skipped: number;
  };
  warnings?: string[];
  warningsCount?: number;
}

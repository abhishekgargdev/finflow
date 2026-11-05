import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  LIABILITY_TYPES,
  NET_WORTH_HISTORY_RANGES,
  NET_WORTH_LIMITS,
  PHYSICAL_ASSET_TYPES,
  SNAPSHOT_SOURCES,
  VALUATION_SOURCES,
  type LiabilityType,
  type NetWorthHistoryRange,
  type PhysicalAssetType,
  type SnapshotSource,
  type ValuationSource,
} from '@/constants/networth';

const currencySchema = z.enum(SUPPORTED_CURRENCY_CODES);
const objectIdStringSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid identifier format');

/**
 * Validates document attachment URLs strictly to allow only HTTPS URLs or
 * same-origin FinFlow document paths (blocking javascript:, data:, file:, and loopback URLs).
 */
export function isSafeAssetDocumentUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (trimmed.startsWith('/api/documents/') || trimmed.startsWith('/documents/')) {
    return !trimmed.includes('..') && !/[\r\n\t]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const assetDocumentAttachmentSchema = z.object({
  name: z.string().trim().min(1, 'Document name is required').max(140),
  url: z
    .string()
    .trim()
    .refine(isSafeAssetDocumentUrl, 'Document URL must be a valid HTTPS link or FinFlow document path'),
  documentId: objectIdStringSchema.optional().nullable(),
  mimeType: z.string().trim().max(120).optional(),
  size: z.number().int().min(0).max(50 * 1024 * 1024).optional(),
  uploadedAt: z.string().datetime().optional(),
});

export type AssetDocumentAttachmentInput = z.infer<typeof assetDocumentAttachmentSchema>;

export const createAssetSchema = z
  .object({
    name: z.string().trim().min(2, 'Asset name must be at least 2 characters').max(120),
    type: z.enum(PHYSICAL_ASSET_TYPES),
    currency: currencySchema.optional(),
    purchaseDate: z.coerce.date(),
    purchaseValue: z
      .number()
      .int('Purchase value must be stored in integer minor units')
      .min(0, 'Purchase value cannot be negative')
      .max(10_000_000_000_000),
    currentValue: z
      .number()
      .int('Current value must be stored in integer minor units')
      .min(0, 'Current value cannot be negative')
      .max(10_000_000_000_000),
    depreciationRate: z.number().min(0).max(100).nullable().optional(),
    appreciationRate: z.number().min(0).max(100).nullable().optional(),
    notes: z.string().trim().max(1000).optional().default(''),
    documents: z
      .array(assetDocumentAttachmentSchema)
      .max(NET_WORTH_LIMITS.MAX_DOCUMENTS_PER_ASSET)
      .optional()
      .default([]),
    aiValuationReminderEnabled: z.boolean().optional().default(true),
  })
  .refine(
    (data) => !(data.depreciationRate && data.depreciationRate > 0 && data.appreciationRate && data.appreciationRate > 0),
    {
      message: 'Specify either depreciation rate or appreciation rate, not both',
      path: ['appreciationRate'],
    },
  );

export type CreateAssetInput = z.infer<typeof createAssetSchema>;

export const updateAssetSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    type: z.enum(PHYSICAL_ASSET_TYPES).optional(),
    currency: currencySchema.optional(),
    purchaseDate: z.coerce.date().optional(),
    purchaseValue: z.number().int().min(0).max(10_000_000_000_000).optional(),
    currentValue: z.number().int().min(0).max(10_000_000_000_000).optional(),
    depreciationRate: z.number().min(0).max(100).nullable().optional(),
    appreciationRate: z.number().min(0).max(100).nullable().optional(),
    notes: z.string().trim().max(1000).optional(),
    documents: z
      .array(assetDocumentAttachmentSchema)
      .max(NET_WORTH_LIMITS.MAX_DOCUMENTS_PER_ASSET)
      .optional(),
    aiValuationReminderEnabled: z.boolean().optional(),
    valuationNote: z.string().trim().max(300).optional(),
    restore: z.boolean().optional(),
  })
  .refine(
    (data) => !(data.depreciationRate && data.depreciationRate > 0 && data.appreciationRate && data.appreciationRate > 0),
    {
      message: 'Specify either depreciation rate or appreciation rate, not both',
      path: ['appreciationRate'],
    },
  );

export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;

export const recordAssetValuationSchema = z.object({
  valueMinor: z
    .number()
    .int('Valuation must be stored in integer minor units')
    .min(0, 'Valuation cannot be negative')
    .max(10_000_000_000_000),
  valuedAt: z.coerce.date().optional(),
  source: z.enum(VALUATION_SOURCES).optional().default('manual'),
  notes: z.string().trim().max(300).optional().default(''),
});

export type RecordAssetValuationInput = z.infer<typeof recordAssetValuationSchema>;

export const listAssetsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  type: z.enum(PHYSICAL_ASSET_TYPES).optional(),
  search: z.string().trim().max(100).optional(),
  needsRevaluation: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  sortBy: z
    .enum(['currentValue', 'purchaseValue', 'purchaseDate', 'name', 'lastValuedAt', 'createdAt'])
    .default('currentValue'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type ListAssetsQuery = z.infer<typeof listAssetsQuerySchema>;

export const createLiabilitySchema = z.object({
  name: z.string().trim().min(2, 'Liability name must be at least 2 characters').max(120),
  type: z.enum(LIABILITY_TYPES),
  currency: currencySchema.optional(),
  outstanding: z
    .number()
    .int('Outstanding balance must be stored in integer minor units')
    .min(0, 'Outstanding balance cannot be negative')
    .max(10_000_000_000_000),
  interestRate: z.number().min(0).max(200).optional().default(0),
  emi: z
    .number()
    .int('EMI must be stored in integer minor units')
    .min(0)
    .max(10_000_000_000)
    .optional()
    .default(0),
  linkedLoanId: objectIdStringSchema.nullable().optional().default(null),
  lenderName: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

export type CreateLiabilityInput = z.infer<typeof createLiabilitySchema>;

export const updateLiabilitySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  type: z.enum(LIABILITY_TYPES).optional(),
  currency: currencySchema.optional(),
  outstanding: z.number().int().min(0).max(10_000_000_000_000).optional(),
  interestRate: z.number().min(0).max(200).optional(),
  emi: z.number().int().min(0).max(10_000_000_000).optional(),
  linkedLoanId: objectIdStringSchema.nullable().optional(),
  lenderName: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(1000).optional(),
  restore: z.boolean().optional(),
});

export type UpdateLiabilityInput = z.infer<typeof updateLiabilitySchema>;

export const listLiabilitiesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  type: z.enum(LIABILITY_TYPES).optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['outstanding', 'emi', 'interestRate', 'name', 'createdAt']).default('outstanding'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type ListLiabilitiesQuery = z.infer<typeof listLiabilitiesQuerySchema>;

export const netWorthHistoryQuerySchema = z.object({
  range: z.enum(NET_WORTH_HISTORY_RANGES).default('1y'),
});

export type NetWorthHistoryQuery = z.infer<typeof netWorthHistoryQuerySchema>;

export interface AssetValuationEntryDTO {
  valueMinor: number;
  valuedAt: string;
  source: ValuationSource;
  notes: string;
}

export interface AssetDTO {
  id: string;
  name: string;
  type: PhysicalAssetType;
  currency: CurrencyCode;
  purchaseDate: string;
  purchaseValue: number;
  currentValue: number;
  projectedValueMinor: number;
  gainLossMinor: number;
  gainLossPercent: number;
  depreciationRate: number | null;
  appreciationRate: number | null;
  notes: string;
  documents: AssetDocumentAttachmentInput[];
  valuationHistory: AssetValuationEntryDTO[];
  lastValuedAt: string;
  daysSinceLastValuation: number;
  needsValuationReview: boolean;
  aiValuationReminderEnabled: boolean;
  lastValuationReminderAt: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LiabilityDTO {
  id: string;
  name: string;
  type: LiabilityType;
  currency: CurrencyCode;
  outstanding: number;
  effectiveOutstandingMinor: number;
  interestRate: number;
  emi: number;
  linkedLoanId: string | null;
  linkedLoanCounterparty: string | null;
  lenderName: string;
  notes: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NetWorthAllocationSliceDTO {
  key: string;
  label: string;
  bucket: 'accounts' | 'investments' | 'assets';
  valueMinor: number;
  sharePercent: number;
  color: string;
}

export interface NetWorthComponentBreakdownDTO {
  accountsLiquidMinor: number;
  creditCardDebtMinor: number;
  accountsNetMinor: number;
  investmentsMinor: number;
  assetsMinor: number;
  liabilitiesMinor: number;
  borrowedLoansMinor: number;
  totalAssetsMinor: number;
  totalLiabilitiesMinor: number;
  netWorthMinor: number;
}

export interface NetWorthSummaryDTO {
  generatedAt: string;
  currency: CurrencyCode;
  breakdown: NetWorthComponentBreakdownDTO;
  previousMonthNetWorthMinor: number | null;
  monthOverMonthDeltaMinor: number | null;
  monthOverMonthDeltaPercent: number | null;
  debtToAssetRatioPercent: number;
  totalMonthlyEmiMinor: number;
  counts: {
    accounts: number;
    investments: number;
    assets: number;
    liabilities: number;
    borrowedLoans: number;
    assetsNeedingRevaluation: number;
  };
  allocation: NetWorthAllocationSliceDTO[];
  assetsByType: Array<{
    type: PhysicalAssetType;
    label: string;
    count: number;
    valueMinor: number;
    sharePercent: number;
    color: string;
  }>;
  liabilitiesByType: Array<{
    type: string;
    label: string;
    count: number;
    valueMinor: number;
    sharePercent: number;
    color: string;
  }>;
  staleAssets: Array<{
    id: string;
    name: string;
    type: PhysicalAssetType;
    currentValue: number;
    daysSinceLastValuation: number;
  }>;
}

export interface NetWorthHistoryPointDTO {
  monthKey: string;
  label: string;
  snapshotDate: string;
  accountsMinor: number;
  investmentsMinor: number;
  assetsMinor: number;
  totalAssetsMinor: number;
  liabilitiesMinor: number;
  borrowedLoansMinor: number;
  creditCardDebtMinor: number;
  totalLiabilitiesMinor: number;
  netWorthMinor: number;
  source: SnapshotSource;
}

export interface NetWorthHistoryDTO {
  currency: CurrencyCode;
  range: NetWorthHistoryRange;
  points: NetWorthHistoryPointDTO[];
  periodChangeMinor: number;
  periodChangePercent: number | null;
  highestNetWorthMinor: number;
  lowestNetWorthMinor: number;
}

export interface AssetAiValuationReviewDTO {
  assetId: string;
  summary: string;
  checklist: string[];
  projectedValueMinor: number;
  disclaimer: string;
  provider: string;
}

export interface NetWorthCronSummaryDTO {
  monthKey: string;
  usersProcessed: number;
  snapshotsCreated: number;
  snapshotsUpdated: number;
  valuationRemindersSent: number;
  errors: number;
}

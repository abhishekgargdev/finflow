import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  ASSET_TYPES,
  COMPOUNDING_FREQUENCIES,
  INVESTMENT_ALERT_TYPES,
  INVESTMENT_LIMITS,
  INVESTMENT_TRANSACTION_TYPES,
  NEWS_SENTIMENTS,
  PRICE_CHART_RANGES,
  SIP_FREQUENCIES,
  type AssetType,
  type CompoundingFrequency,
  type InvestmentAlertType,
  type InvestmentTransactionType,
  type NewsSentiment,
  type PriceChartRange,
  type SipFrequency,
} from '@/constants/investments';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const symbolRegex = /^[A-Za-z0-9._^:-]{1,32}$/;

const optionalObjectIdSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || objectIdRegex.test(v), 'Invalid account ID');

const dateInputSchema = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), 'Invalid date');

export const fixedReturnConfigSchema = z
  .object({
    annualRatePercent: z.number().min(0).max(50),
    startDate: dateInputSchema,
    maturityDate: dateInputSchema.optional().nullable().default(null),
    compoundingFrequency: z.enum(COMPOUNDING_FREQUENCIES).default('quarterly'),
    monthlyInstallmentMinor: z.number().int().min(0).optional().nullable().default(null),
  })
  .superRefine((val, ctx) => {
    if (val.maturityDate && val.maturityDate.getTime() < val.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maturityDate'],
        message: 'Maturity date must be on or after start date',
      });
    }
  });

export const sipConfigSchema = z.object({
  amountMinor: z.number().int().positive('SIP amount must be greater than zero'),
  frequency: z.enum(SIP_FREQUENCIES).default('monthly'),
  dayOfMonth: z.number().int().min(1).max(28).default(5),
  nextRunAt: dateInputSchema,
  active: z.boolean().default(true),
  autoPostAccountId: optionalObjectIdSchema.default(null),
});

export const createHoldingSchema = z
  .object({
    assetType: z.enum(ASSET_TYPES),
    symbol: z
      .string()
      .trim()
      .min(1, 'Symbol or code is required')
      .max(32)
      .regex(symbolRegex, 'Symbol may only contain letters, numbers, ., -, _, :, ^')
      .transform((v) => v.toUpperCase()),
    name: z.string().trim().min(1, 'Holding name is required').max(140),
    exchange: z
      .string()
      .trim()
      .max(24)
      .optional()
      .default('')
      .transform((v) => v.toUpperCase()),
    quantity: z.number().min(0, 'Quantity cannot be negative').max(1_000_000_000),
    avgBuyPrice: z.number().int('Price must be integer minor units').min(0),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).default('INR'),
    accountId: optionalObjectIdSchema.default(null),
    notes: z.string().trim().max(1000).optional().default(''),
    fixedReturn: fixedReturnConfigSchema.optional().nullable().default(null),
    sip: sipConfigSchema.optional().nullable().default(null),
    lossAlertThresholdPercent: z.number().min(1).max(95).optional().nullable().default(null),
    autoPostIncome: z.boolean().optional().default(false),
    purchaseDate: dateInputSchema.optional(),
    syncAccountBalance: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const isFixed =
      data.assetType === 'fd' ||
      data.assetType === 'rd' ||
      data.assetType === 'ppf' ||
      data.assetType === 'nps' ||
      data.assetType === 'bond';
    if (isFixed && !data.fixedReturn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fixedReturn'],
        message: 'Rate and start date are required for fixed-return assets',
      });
    }
    if (data.quantity > 0 && data.avgBuyPrice <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['avgBuyPrice'],
        message: 'Average buy price must be greater than zero when quantity > 0',
      });
    }
    if (data.syncAccountBalance && !data.accountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['accountId'],
        message: 'Select a linked account to sync balance',
      });
    }
  });

export const updateHoldingSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  exchange: z
    .string()
    .trim()
    .max(24)
    .transform((v) => v.toUpperCase())
    .optional(),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
  accountId: optionalObjectIdSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
  fixedReturn: fixedReturnConfigSchema.nullable().optional(),
  sip: sipConfigSchema.nullable().optional(),
  lossAlertThresholdPercent: z.number().min(1).max(95).nullable().optional(),
  autoPostIncome: z.boolean().optional(),
});

export const createInvestmentTransactionSchema = z
  .object({
    holdingId: z.string().trim().regex(objectIdRegex, 'Invalid holding ID'),
    type: z.enum(INVESTMENT_TRANSACTION_TYPES),
    quantity: z.number().min(0).max(1_000_000_000).default(0),
    price: z.number().int('Amount/price must be integer minor units').positive('Must be > 0'),
    fees: z.number().int('Fees must be integer minor units').min(0).default(0),
    date: dateInputSchema,
    accountId: optionalObjectIdSchema.default(null),
    notes: z.string().trim().max(500).optional().default(''),
    syncAccountBalance: z.boolean().optional().default(false),
    postToIncome: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const needsQty = data.type === 'buy' || data.type === 'sell' || data.type === 'sip';
    if (needsQty && data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: 'Quantity must be greater than zero for buy, sell, or SIP transactions',
      });
    }
    if ((data.syncAccountBalance || data.postToIncome) && !data.accountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['accountId'],
        message: 'Select a linked account to sync balance or post income',
      });
    }
  });

export const listHoldingsQuerySchema = z.object({
  assetType: z.enum(ASSET_TYPES).optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['value', 'pnl', 'pnlPercent', 'name', 'createdAt']).default('value'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const listTransactionsQuerySchema = z.object({
  holdingId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || objectIdRegex.test(v), 'Invalid holding ID'),
  type: z.enum(INVESTMENT_TRANSACTION_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const batchPriceItemSchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(symbolRegex)
    .transform((v) => v.toUpperCase()),
  assetType: z.enum(ASSET_TYPES).default('stock'),
  exchange: z
    .string()
    .trim()
    .max(24)
    .optional()
    .default('NSE')
    .transform((v) => v.toUpperCase()),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).default('INR'),
});

export const batchPricesBodySchema = z.object({
  items: z.array(batchPriceItemSchema).min(1).max(INVESTMENT_LIMITS.MAX_BATCH_QUOTES),
  forceRefresh: z.boolean().optional().default(false),
});

export const priceHistoryQuerySchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(symbolRegex)
    .transform((v) => v.toUpperCase()),
  assetType: z.enum(ASSET_TYPES).default('stock'),
  exchange: z
    .string()
    .trim()
    .max(24)
    .optional()
    .default('NSE')
    .transform((v) => v.toUpperCase()),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).default('INR'),
  range: z.enum(PRICE_CHART_RANGES).default('1M'),
});

export const watchlistAddSchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(symbolRegex)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1).max(140),
  assetType: z.enum(ASSET_TYPES).default('stock'),
  exchange: z
    .string()
    .trim()
    .max(24)
    .optional()
    .default('NSE')
    .transform((v) => v.toUpperCase()),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).default('INR'),
});

export const watchlistRemoveSchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .transform((v) => v.toUpperCase()),
});

export const newsQuerySchema = z.object({
  symbol: z
    .string()
    .trim()
    .max(32)
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined)),
  limit: z.coerce.number().int().min(1).max(INVESTMENT_LIMITS.MAX_NEWS_ITEMS).default(12),
});

export const markAlertsReadSchema = z.object({
  alertIds: z.array(z.string().trim().regex(objectIdRegex)).max(100).optional(),
  markAll: z.boolean().optional().default(false),
});

export type CreateHoldingInput = z.infer<typeof createHoldingSchema>;
export type UpdateHoldingInput = z.infer<typeof updateHoldingSchema>;
export type CreateInvestmentTransactionInput = z.infer<typeof createInvestmentTransactionSchema>;
export type ListHoldingsQuery = z.infer<typeof listHoldingsQuerySchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type BatchPriceItemInput = z.infer<typeof batchPriceItemSchema>;
export type BatchPricesBody = z.infer<typeof batchPricesBodySchema>;
export type WatchlistAddInput = z.infer<typeof watchlistAddSchema>;

// ---------------------------------------------------------------------------
// Response DTOs
// ---------------------------------------------------------------------------

export interface MarketQuoteDTO {
  symbol: string;
  assetType: AssetType;
  exchange: string;
  currency: CurrencyCode;
  priceMinor: number;
  changeMinor: number;
  changePercent: number;
  provider: string;
  isStale: boolean;
  staleReason: string | null;
  fetchedAt: string;
}

export interface PricePointDTO {
  timestamp: string;
  label: string;
  priceMinor: number;
}

export interface FixedReturnDTO {
  annualRatePercent: number;
  startDate: string;
  maturityDate: string | null;
  compoundingFrequency: CompoundingFrequency;
  monthlyInstallmentMinor: number | null;
}

export interface SipDTO {
  amountMinor: number;
  frequency: SipFrequency;
  dayOfMonth: number;
  nextRunAt: string;
  active: boolean;
  autoPostAccountId: string | null;
}

export interface HoldingDTO {
  id: string;
  assetType: AssetType;
  symbol: string;
  name: string;
  exchange: string;
  quantity: number;
  avgBuyPriceMinor: number;
  currentPriceMinor: number;
  dayChangeMinor: number;
  dayChangePercent: number;
  investedMinor: number;
  currentValueMinor: number;
  unrealizedPnlMinor: number;
  unrealizedPnlPercent: number;
  realizedPnlMinor: number;
  totalFeesMinor: number;
  totalDividendInterestMinor: number;
  xirrPercent: number | null;
  allocationPercent: number;
  currency: CurrencyCode;
  accountId: string | null;
  notes: string;
  fixedReturn: FixedReturnDTO | null;
  sip: SipDTO | null;
  lossAlertThresholdPercent: number | null;
  autoPostIncome: boolean;
  priceProvider: string;
  isStalePrice: boolean;
  staleReason: string | null;
  priceFetchedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestmentTransactionDTO {
  id: string;
  holdingId: string;
  holdingSymbol?: string;
  holdingName?: string;
  type: InvestmentTransactionType;
  quantity: number;
  priceMinor: number;
  totalMinor: number;
  feesMinor: number;
  date: string;
  accountId: string | null;
  notes: string;
  linkedIncomeId: string | null;
  createdAt: string;
}

export interface AllocationSliceDTO {
  key: string;
  label: string;
  valueMinor: number;
  investedMinor: number;
  sharePercent: number;
  color: string;
}

export interface InvestmentAlertDTO {
  id: string;
  holdingId: string | null;
  type: InvestmentAlertType;
  symbol: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface PortfolioSummaryDTO {
  currency: CurrencyCode;
  totalInvestedMinor: number;
  currentValueMinor: number;
  dayChangeMinor: number;
  dayChangePercent: number;
  totalPnlMinor: number;
  totalPnlPercent: number;
  unrealizedPnlMinor: number;
  realizedPnlMinor: number;
  totalDividendInterestMinor: number;
  totalFeesMinor: number;
  xirrPercent: number | null;
  holdingsCount: number;
  monthlySipCommitmentMinor: number;
  activeSipsCount: number;
  staleCount: number;
  allocationByAssetType: AllocationSliceDTO[];
  allocationByHolding: AllocationSliceDTO[];
  topGainers: HoldingDTO[];
  topLosers: HoldingDTO[];
  upcomingSips: Array<{
    holdingId: string;
    symbol: string;
    name: string;
    amountMinor: number;
    currency: CurrencyCode;
    nextRunAt: string;
    frequency: SipFrequency;
  }>;
  unreadAlerts: InvestmentAlertDTO[];
  holdings: HoldingDTO[];
}

export interface HoldingDetailDTO {
  holding: HoldingDTO;
  transactions: InvestmentTransactionDTO[];
  priceHistory: PricePointDTO[];
  range: PriceChartRange;
}

export interface WatchlistItemDTO {
  symbol: string;
  name: string;
  assetType: AssetType;
  exchange: string;
  currency: CurrencyCode;
  addedAt: string;
  quote: MarketQuoteDTO | null;
}

export interface MarketNewsItemDTO {
  id: string;
  symbol: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  sentiment: NewsSentiment;
}

export interface HoldingAiAnalysisDTO {
  holdingId: string;
  symbol: string;
  name: string;
  summary: string;
  reasons: string[];
  risks: string[];
  whatToWatch: string[];
  headlinesUsed: Array<{ title: string; source: string; sentiment: NewsSentiment }>;
  provider: string;
  model: string;
  generatedAt: string;
  disclaimer: string;
}

export const NEWS_SENTIMENT_META: Record<
  NewsSentiment,
  { label: string; textClass: string }
> = {
  positive: { label: 'Positive', textClass: 'text-emerald-400' },
  neutral: { label: 'Neutral', textClass: 'text-fg-muted' },
  negative: { label: 'Negative', textClass: 'text-rose-400' },
};

export const ALERT_TYPE_LABELS: Record<InvestmentAlertType, string> = {
  loss_alert: 'Loss Alert',
  sip_reminder: 'SIP Due',
};

export const _typeGuardCheck: readonly NewsSentiment[] = NEWS_SENTIMENTS;
export const _alertGuardCheck: readonly InvestmentAlertType[] = INVESTMENT_ALERT_TYPES;

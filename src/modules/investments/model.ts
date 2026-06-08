import mongoose, { Schema, type Model } from 'mongoose';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  ASSET_TYPES,
  COMPOUNDING_FREQUENCIES,
  INVESTMENT_ALERT_TYPES,
  INVESTMENT_TRANSACTION_TYPES,
  SIP_FREQUENCIES,
  type AssetType,
  type CompoundingFrequency,
  type InvestmentAlertType,
  type InvestmentTransactionType,
  type SipFrequency,
} from '@/constants/investments';
import type { SoftDeletableDocument } from '@/lib/base-repository';

// ---------------------------------------------------------------------------
// 1. Holding Model
// ---------------------------------------------------------------------------

export interface FixedReturnSubdoc {
  annualRatePercent: number;
  startDate: Date;
  maturityDate: Date | null;
  compoundingFrequency: CompoundingFrequency;
  monthlyInstallmentMinor: number | null;
}

export interface SipSubdoc {
  amountMinor: number;
  frequency: SipFrequency;
  dayOfMonth: number;
  nextRunAt: Date;
  active: boolean;
  autoPostAccountId: string | null;
}

export interface HoldingDocument extends SoftDeletableDocument {
  assetType: AssetType;
  symbol: string;
  name: string;
  exchange: string;
  quantity: number;
  /** Integer minor units per unit of the asset. */
  avgBuyPrice: number;
  currency: CurrencyCode;
  accountId: string | null;
  notes: string;
  fixedReturn: FixedReturnSubdoc | null;
  sip: SipSubdoc | null;
  lossAlertThresholdPercent: number | null;
  autoPostIncome: boolean;
  lastLossAlertAt: Date | null;
  lastSipRemindedAt: Date | null;
  isDemo?: boolean;
}

const fixedReturnSchema = new Schema<FixedReturnSubdoc>(
  {
    annualRatePercent: { type: Number, required: true, min: 0, max: 50 },
    startDate: { type: Date, required: true },
    maturityDate: { type: Date, default: null },
    compoundingFrequency: {
      type: String,
      enum: COMPOUNDING_FREQUENCIES,
      default: 'quarterly',
    },
    monthlyInstallmentMinor: { type: Number, default: null },
  },
  { _id: false },
);

const sipSchema = new Schema<SipSubdoc>(
  {
    amountMinor: { type: Number, required: true, min: 1 },
    frequency: { type: String, enum: SIP_FREQUENCIES, default: 'monthly' },
    dayOfMonth: { type: Number, required: true, min: 1, max: 28, default: 5 },
    nextRunAt: { type: Date, required: true },
    active: { type: Boolean, default: true },
    autoPostAccountId: { type: String, default: null },
  },
  { _id: false },
);

const holdingSchema = new Schema<HoldingDocument>(
  {
    userId: { type: String, required: true, index: true },
    assetType: { type: String, enum: ASSET_TYPES, required: true },
    symbol: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    exchange: { type: String, trim: true, uppercase: true, maxlength: 24, default: '' },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    avgBuyPrice: { type: Number, required: true, min: 0, default: 0 },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, required: true, default: 'INR' },
    accountId: { type: String, default: null },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    fixedReturn: { type: fixedReturnSchema, default: null },
    sip: { type: sipSchema, default: null },
    lossAlertThresholdPercent: { type: Number, default: null },
    autoPostIncome: { type: Boolean, default: false },
    lastLossAlertAt: { type: Date, default: null },
    lastSipRemindedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'investment_holdings' },
);

holdingSchema.index({ userId: 1, deletedAt: 1, assetType: 1 });
holdingSchema.index({ userId: 1, deletedAt: 1, symbol: 1 });
holdingSchema.index({ deletedAt: 1, 'sip.active': 1, 'sip.nextRunAt': 1 });
holdingSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

// ---------------------------------------------------------------------------
// 2. InvestmentTransaction Model
// ---------------------------------------------------------------------------

export interface InvestmentTransactionDocument extends SoftDeletableDocument {
  holdingId: string;
  type: InvestmentTransactionType;
  quantity: number;
  /** Integer minor units: per-unit price for buy/sell/sip; total payout for dividend/interest. */
  price: number;
  /** Integer minor units. */
  fees: number;
  date: Date;
  accountId: string | null;
  notes: string;
  linkedIncomeId: string | null;
}

const investmentTransactionSchema = new Schema<InvestmentTransactionDocument>(
  {
    userId: { type: String, required: true, index: true },
    holdingId: { type: String, required: true, index: true },
    type: { type: String, enum: INVESTMENT_TRANSACTION_TYPES, required: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    price: { type: Number, required: true, min: 1 },
    fees: { type: Number, required: true, min: 0, default: 0 },
    date: { type: Date, required: true },
    accountId: { type: String, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    linkedIncomeId: { type: String, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'investment_transactions' },
);

investmentTransactionSchema.index({ userId: 1, holdingId: 1, deletedAt: 1, date: -1 });
investmentTransactionSchema.index({ userId: 1, deletedAt: 1, date: -1 });

// ---------------------------------------------------------------------------
// 3. PriceSnapshot Model (Shared Market Cache & Historical Series)
// ---------------------------------------------------------------------------

export interface PriceSnapshotDocument extends mongoose.Document {
  symbol: string;
  assetType: AssetType;
  exchange: string;
  currency: CurrencyCode;
  /** Integer minor units. */
  price: number;
  /** Integer minor units daily delta. */
  change: number;
  changePercent: number;
  provider: string;
  fetchedAt: Date;
}

const priceSnapshotSchema = new Schema<PriceSnapshotDocument>(
  {
    symbol: { type: String, required: true, uppercase: true, trim: true },
    assetType: { type: String, enum: ASSET_TYPES, required: true },
    exchange: { type: String, uppercase: true, trim: true, default: '' },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, required: true, default: 'INR' },
    price: { type: Number, required: true, min: 0 },
    change: { type: Number, required: true, default: 0 },
    changePercent: { type: Number, required: true, default: 0 },
    provider: { type: String, required: true, trim: true },
    fetchedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: false, collection: 'price_snapshots' },
);

priceSnapshotSchema.index({ symbol: 1, assetType: 1, currency: 1, fetchedAt: -1 });
priceSnapshotSchema.index({ fetchedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 400 });

// ---------------------------------------------------------------------------
// 4. Watchlist Model
// ---------------------------------------------------------------------------

export interface WatchlistSymbolSubdoc {
  symbol: string;
  name: string;
  assetType: AssetType;
  exchange: string;
  currency: CurrencyCode;
  addedAt: Date;
}

export interface WatchlistDocument extends SoftDeletableDocument {
  symbols: WatchlistSymbolSubdoc[];
}

const watchlistSymbolSchema = new Schema<WatchlistSymbolSubdoc>(
  {
    symbol: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    assetType: { type: String, enum: ASSET_TYPES, default: 'stock' },
    exchange: { type: String, uppercase: true, trim: true, default: 'NSE' },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: 'INR' },
    addedAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const watchlistSchema = new Schema<WatchlistDocument>(
  {
    userId: { type: String, required: true, unique: true },
    symbols: { type: [watchlistSymbolSchema], default: [] },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'investment_watchlists' },
);

// ---------------------------------------------------------------------------
// 5. InvestmentAlert Model (In-app Loss Alerts & SIP Reminders)
// ---------------------------------------------------------------------------

export interface InvestmentAlertDocument extends SoftDeletableDocument {
  holdingId: string | null;
  type: InvestmentAlertType;
  symbol: string;
  title: string;
  message: string;
  idempotencyKey: string;
  readAt: Date | null;
}

const investmentAlertSchema = new Schema<InvestmentAlertDocument>(
  {
    userId: { type: String, required: true, index: true },
    holdingId: { type: String, default: null },
    type: { type: String, enum: INVESTMENT_ALERT_TYPES, required: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    idempotencyKey: { type: String, required: true, unique: true },
    readAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'investment_alerts' },
);

investmentAlertSchema.index({ userId: 1, deletedAt: 1, readAt: 1, createdAt: -1 });

export const HoldingModel: Model<HoldingDocument> =
  (mongoose.models.Holding as Model<HoldingDocument>) ||
  mongoose.model<HoldingDocument>('Holding', holdingSchema);

export const InvestmentTransactionModel: Model<InvestmentTransactionDocument> =
  (mongoose.models.InvestmentTransaction as Model<InvestmentTransactionDocument>) ||
  mongoose.model<InvestmentTransactionDocument>(
    'InvestmentTransaction',
    investmentTransactionSchema,
  );

export const PriceSnapshotModel: Model<PriceSnapshotDocument> =
  (mongoose.models.PriceSnapshot as Model<PriceSnapshotDocument>) ||
  mongoose.model<PriceSnapshotDocument>('PriceSnapshot', priceSnapshotSchema);

export const WatchlistModel: Model<WatchlistDocument> =
  (mongoose.models.Watchlist as Model<WatchlistDocument>) ||
  mongoose.model<WatchlistDocument>('Watchlist', watchlistSchema);

export const InvestmentAlertModel: Model<InvestmentAlertDocument> =
  (mongoose.models.InvestmentAlert as Model<InvestmentAlertDocument>) ||
  mongoose.model<InvestmentAlertDocument>('InvestmentAlert', investmentAlertSchema);

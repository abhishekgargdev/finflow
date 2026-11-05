import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  LIABILITY_TYPES,
  PHYSICAL_ASSET_TYPES,
  SNAPSHOT_SOURCES,
  VALUATION_SOURCES,
  type LiabilityType,
  type PhysicalAssetType,
  type SnapshotSource,
  type ValuationSource,
} from '@/constants/networth';
import type { SoftDeletableDocument } from '@/lib/base-repository';

export interface AssetDocumentAttachmentRecord {
  name: string;
  url: string;
  documentId?: string | null;
  mimeType?: string;
  size?: number;
  uploadedAt?: Date;
}

export interface AssetValuationEntryRecord {
  valueMinor: number;
  valuedAt: Date;
  source: ValuationSource;
  notes: string;
}

export interface AssetDocument extends SoftDeletableDocument {
  _id: Types.ObjectId | string;
  userId: string;
  name: string;
  type: PhysicalAssetType;
  currency: CurrencyCode;
  purchaseDate: Date;
  purchaseValue: number;
  currentValue: number;
  depreciationRate: number | null;
  appreciationRate: number | null;
  notes: string;
  documents: AssetDocumentAttachmentRecord[];
  valuationHistory: AssetValuationEntryRecord[];
  lastValuedAt: Date;
  aiValuationReminderEnabled: boolean;
  lastValuationReminderAt: Date | null;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const assetDocumentAttachmentSubSchema = new Schema<AssetDocumentAttachmentRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    url: { type: String, required: true, trim: true, maxlength: 1000 },
    documentId: { type: String, default: null },
    mimeType: { type: String, trim: true, maxlength: 120 },
    size: { type: Number, min: 0 },
    uploadedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const valuationEntrySubSchema = new Schema<AssetValuationEntryRecord>(
  {
    valueMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Valuation must be stored in integer minor units',
      },
    },
    valuedAt: { type: Date, required: true, default: () => new Date() },
    source: { type: String, enum: VALUATION_SOURCES, default: 'manual' },
    notes: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { _id: false },
);

const assetSchema = new Schema<AssetDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: PHYSICAL_ASSET_TYPES, required: true },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: DEFAULT_CURRENCY },
    purchaseDate: { type: Date, required: true },
    purchaseValue: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Purchase value must be stored in integer minor units',
      },
    },
    currentValue: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Current value must be stored in integer minor units',
      },
    },
    depreciationRate: { type: Number, default: null, min: 0, max: 100 },
    appreciationRate: { type: Number, default: null, min: 0, max: 100 },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    documents: { type: [assetDocumentAttachmentSubSchema], default: [] },
    valuationHistory: { type: [valuationEntrySubSchema], default: [] },
    lastValuedAt: { type: Date, required: true, default: () => new Date() },
    aiValuationReminderEnabled: { type: Boolean, default: true },
    lastValuationReminderAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'assets',
    timestamps: true,
  },
);

assetSchema.index({ userId: 1, deletedAt: 1, type: 1 });
assetSchema.index({ userId: 1, deletedAt: 1, currentValue: -1 });
assetSchema.index({ deletedAt: 1, aiValuationReminderEnabled: 1, lastValuedAt: 1 });
assetSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

export interface LiabilityDocument extends SoftDeletableDocument {
  _id: Types.ObjectId | string;
  userId: string;
  name: string;
  type: LiabilityType;
  currency: CurrencyCode;
  outstanding: number;
  interestRate: number;
  emi: number;
  linkedLoanId: string | null;
  lenderName: string;
  notes: string;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const liabilitySchema = new Schema<LiabilityDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: LIABILITY_TYPES, required: true },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: DEFAULT_CURRENCY },
    outstanding: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Outstanding balance must be stored in integer minor units',
      },
    },
    interestRate: { type: Number, default: 0, min: 0, max: 200 },
    emi: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'EMI must be stored in integer minor units',
      },
    },
    linkedLoanId: { type: String, default: null },
    lenderName: { type: String, default: '', trim: true, maxlength: 100 },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'liabilities',
    timestamps: true,
  },
);

liabilitySchema.index({ userId: 1, deletedAt: 1, type: 1 });
liabilitySchema.index({ userId: 1, deletedAt: 1, outstanding: -1 });
liabilitySchema.index({ userId: 1, deletedAt: 1, linkedLoanId: 1 });
liabilitySchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

export interface NetWorthSnapshotAssetSlice {
  type: string;
  valueMinor: number;
}

export interface NetWorthSnapshotDocument extends SoftDeletableDocument {
  _id: Types.ObjectId | string;
  userId: string;
  monthKey: string;
  snapshotDate: Date;
  currency: CurrencyCode;
  accountsMinor: number;
  creditCardDebtMinor: number;
  investmentsMinor: number;
  assetsMinor: number;
  liabilitiesMinor: number;
  borrowedLoansMinor: number;
  totalAssetsMinor: number;
  totalLiabilitiesMinor: number;
  netWorthMinor: number;
  assetBreakdown: NetWorthSnapshotAssetSlice[];
  source: SnapshotSource;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const snapshotSliceSubSchema = new Schema<NetWorthSnapshotAssetSlice>(
  {
    type: { type: String, required: true, trim: true },
    valueMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const netWorthSnapshotSchema = new Schema<NetWorthSnapshotDocument>(
  {
    userId: { type: String, required: true, index: true },
    monthKey: { type: String, required: true, trim: true, match: /^\d{4}-\d{2}$/ },
    snapshotDate: { type: Date, required: true },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: DEFAULT_CURRENCY },
    accountsMinor: { type: Number, required: true, default: 0 },
    creditCardDebtMinor: { type: Number, required: true, default: 0, min: 0 },
    investmentsMinor: { type: Number, required: true, default: 0, min: 0 },
    assetsMinor: { type: Number, required: true, default: 0, min: 0 },
    liabilitiesMinor: { type: Number, required: true, default: 0, min: 0 },
    borrowedLoansMinor: { type: Number, required: true, default: 0, min: 0 },
    totalAssetsMinor: { type: Number, required: true, default: 0 },
    totalLiabilitiesMinor: { type: Number, required: true, default: 0, min: 0 },
    netWorthMinor: { type: Number, required: true, default: 0 },
    assetBreakdown: { type: [snapshotSliceSubSchema], default: [] },
    source: { type: String, enum: SNAPSHOT_SOURCES, default: 'cron' },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'net_worth_snapshots',
    timestamps: true,
  },
);

netWorthSnapshotSchema.index({ userId: 1, monthKey: 1 }, { unique: true });
netWorthSnapshotSchema.index({ userId: 1, deletedAt: 1, snapshotDate: -1 });

export const AssetModel: Model<AssetDocument> =
  (mongoose.models.Asset as Model<AssetDocument> | undefined) ??
  mongoose.model<AssetDocument>('Asset', assetSchema);

export const LiabilityModel: Model<LiabilityDocument> =
  (mongoose.models.Liability as Model<LiabilityDocument> | undefined) ??
  mongoose.model<LiabilityDocument>('Liability', liabilitySchema);

export const NetWorthSnapshotModel: Model<NetWorthSnapshotDocument> =
  (mongoose.models.NetWorthSnapshot as Model<NetWorthSnapshotDocument> | undefined) ??
  mongoose.model<NetWorthSnapshotDocument>('NetWorthSnapshot', netWorthSnapshotSchema);

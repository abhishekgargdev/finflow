import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { ACCOUNT_TYPES, type AccountType } from '@/constants/accounts';
export type { AccountType };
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
import type { SoftDeletableDocument } from '@/lib/base-repository';

export interface AccountDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  type: AccountType;
  bankName: string | null;
  last4: string | null;
  currency: CurrencyCode;
  /** Opening balance stored strictly in integer minor units (paise/cents). */
  openingBalance: number;
  /** Current balance stored strictly in integer minor units (paise/cents). */
  currentBalance: number;
  /** Optional minimum balance alert threshold in integer minor units. */
  minimumBalance: number | null;
  color: CategoryTone;
  icon: CategoryIconKey;
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  creditLimit: number | null;
  billingDay: number | null;
  dueDay: number | null;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const accountSchema = new Schema<AccountDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    type: {
      type: String,
      enum: ACCOUNT_TYPES,
      required: true,
    },
    bankName: { type: String, trim: true, maxlength: 60, default: null },
    last4: { type: String, trim: true, maxlength: 4, default: null },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    openingBalance: { type: Number, required: true, default: 0 },
    currentBalance: { type: Number, required: true, default: 0 },
    minimumBalance: { type: Number, default: null, min: 0 },
    color: { type: String, enum: CATEGORY_COLOR_KEYS, default: 'sky' },
    icon: { type: String, enum: CATEGORY_ICON_KEYS, default: 'landmark' },
    isDefault: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0, min: 0 },
    creditLimit: { type: Number, default: null, min: 0 },
    billingDay: { type: Number, default: null, min: 1, max: 31 },
    dueDay: { type: Number, default: null, min: 1, max: 31 },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'accounts',
  },
);

accountSchema.index({ userId: 1, deletedAt: 1, sortOrder: 1 });
accountSchema.index({ userId: 1, type: 1, isArchived: 1, deletedAt: 1 });
accountSchema.index({ userId: 1, isDefault: 1, deletedAt: 1 });
accountSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

export const AccountModel: Model<AccountDocument> =
  (mongoose.models.Account as Model<AccountDocument> | undefined) ??
  mongoose.model<AccountDocument>('Account', accountSchema);

export interface TransferDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
  feeMinor: number;
  currency: CurrencyCode;
  note: string;
  occurredAt: Date;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const transferSchema = new Schema<TransferDocument>(
  {
    userId: { type: String, required: true, index: true },
    fromAccountId: { type: String, required: true, index: true },
    toAccountId: { type: String, required: true, index: true },
    amountMinor: { type: Number, required: true, min: 1 },
    feeMinor: { type: Number, required: true, default: 0, min: 0 },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    note: { type: String, trim: true, maxlength: 240, default: '' },
    occurredAt: { type: Date, required: true, default: () => new Date() },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'transfers',
  },
);

transferSchema.index({ userId: 1, occurredAt: -1 });
transferSchema.index({ userId: 1, fromAccountId: 1, occurredAt: -1 });
transferSchema.index({ userId: 1, toAccountId: 1, occurredAt: -1 });

export const TransferModel: Model<TransferDocument> =
  (mongoose.models.Transfer as Model<TransferDocument> | undefined) ??
  mongoose.model<TransferDocument>('Transfer', transferSchema);

export interface BalanceAdjustmentDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  accountId: string;
  previousBalanceMinor: number;
  newBalanceMinor: number;
  deltaMinor: number;
  reason: string;
  performedAt: Date;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const balanceAdjustmentSchema = new Schema<BalanceAdjustmentDocument>(
  {
    userId: { type: String, required: true, index: true },
    accountId: { type: String, required: true, index: true },
    previousBalanceMinor: { type: Number, required: true },
    newBalanceMinor: { type: Number, required: true },
    deltaMinor: { type: Number, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 240 },
    performedAt: { type: Date, required: true, default: () => new Date() },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'balance_adjustments',
  },
);

balanceAdjustmentSchema.index({ userId: 1, accountId: 1, performedAt: -1 });

export const BalanceAdjustmentModel: Model<BalanceAdjustmentDocument> =
  (mongoose.models.BalanceAdjustment as Model<BalanceAdjustmentDocument> | undefined) ??
  mongoose.model<BalanceAdjustmentDocument>('BalanceAdjustment', balanceAdjustmentSchema);

import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  BILL_AMOUNT_MODES,
  BILL_FREQUENCIES,
  BILL_LIMITS,
  BILL_PAYMENT_STATUSES,
  BILL_STATUSES,
  BILL_TYPES,
  type BillAmountMode,
  type BillFrequency,
  type BillPaymentStatus,
  type BillStatus,
  type BillType,
} from '@/constants/bills';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import type { SoftDeletableDocument } from '@/lib/base-repository';

export interface PriceChangeRecord {
  previousAmount: number;
  newAmount: number;
  changedAt: Date;
  note: string;
}

export interface DueDateOverrideRecord {
  /** Original cycle date key YYYY-MM-DD */
  originalDueDateKey: string;
  /** Rescheduled one-off due date (UTC start of day) */
  rescheduledDate: Date;
  updatedAt: Date;
  note: string;
}

export interface BillDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  normalizedName: string;
  type: BillType;
  /** Strictly integer minor units (paise/cents). */
  amount: number;
  amountType: BillAmountMode;
  currency: CurrencyCode;
  frequency: BillFrequency;
  customIntervalDays: number | null;
  dueDay: number | null;
  dueDate: Date | null;
  reminderDaysBefore: number[];
  accountId: string | null;
  categoryId: string | null;
  autoPay: boolean;
  status: BillStatus;
  startDate: Date;
  endDate: Date | null;
  provider: string;
  notes: string;
  url: string;
  priceHistory: PriceChangeRecord[];
  /** Stores one-off calendar drag-to-reschedule overrides without mutating recurring dueDay. */
  dueDateOverrides: DueDateOverrideRecord[];
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BillPaymentDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  billId: string;
  dueDate: Date;
  /** YYYY-MM-DD canonical cycle key for idempotent pay/skip/snooze tracking. */
  dueDateKey: string;
  paidDate: Date | null;
  /** Strictly integer minor units. */
  amount: number;
  currency: CurrencyCode;
  expenseId: string | null;
  status: BillPaymentStatus;
  snoozedUntil: Date | null;
  notes: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const priceChangeSubSchema = new Schema<PriceChangeRecord>(
  {
    previousAmount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Previous amount must be integer minor units',
      },
    },
    newAmount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'New amount must be integer minor units',
      },
    },
    changedAt: { type: Date, required: true, default: () => new Date() },
    note: { type: String, trim: true, maxlength: 240, default: '' },
  },
  { _id: false },
);

const dueDateOverrideSubSchema = new Schema<DueDateOverrideRecord>(
  {
    originalDueDateKey: { type: String, required: true, trim: true, maxlength: 16 },
    rescheduledDate: { type: Date, required: true },
    updatedAt: { type: Date, required: true, default: () => new Date() },
    note: { type: String, trim: true, maxlength: 240, default: '' },
  },
  { _id: false },
);

const billSchema = new Schema<BillDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: BILL_LIMITS.MAX_NAME_LENGTH,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: BILL_LIMITS.MAX_NAME_LENGTH,
    },
    type: {
      type: String,
      enum: BILL_TYPES,
      required: true,
      default: 'utility',
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Bill amount must be integer minor units',
      },
    },
    amountType: {
      type: String,
      enum: BILL_AMOUNT_MODES,
      default: 'fixed',
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    frequency: {
      type: String,
      enum: BILL_FREQUENCIES,
      required: true,
      default: 'monthly',
    },
    customIntervalDays: {
      type: Number,
      default: null,
      min: 1,
      max: BILL_LIMITS.MAX_CUSTOM_INTERVAL_DAYS,
    },
    dueDay: {
      type: Number,
      default: null,
      min: 1,
      max: 31,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    reminderDaysBefore: {
      type: [Number],
      default: () => [...BILL_LIMITS.DEFAULT_REMINDER_DAYS],
    },
    accountId: { type: String, default: null },
    categoryId: { type: String, default: null },
    autoPay: { type: Boolean, default: false },
    status: {
      type: String,
      enum: BILL_STATUSES,
      default: 'active',
    },
    startDate: { type: Date, required: true, default: () => new Date() },
    endDate: { type: Date, default: null },
    provider: {
      type: String,
      trim: true,
      maxlength: BILL_LIMITS.MAX_PROVIDER_LENGTH,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: BILL_LIMITS.MAX_NOTES_LENGTH,
      default: '',
    },
    url: {
      type: String,
      trim: true,
      maxlength: BILL_LIMITS.MAX_URL_LENGTH,
      default: '',
    },
    priceHistory: { type: [priceChangeSubSchema], default: [] },
    dueDateOverrides: { type: [dueDateOverrideSubSchema], default: [] },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'bills',
  },
);

billSchema.index({ userId: 1, deletedAt: 1, status: 1, type: 1 });
billSchema.index({ userId: 1, deletedAt: 1, normalizedName: 1 });
billSchema.index({ deletedAt: 1, status: 1, dueDay: 1 });
billSchema.index({ deletedAt: 1, status: 1, dueDate: 1 });
billSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

const billPaymentSchema = new Schema<BillPaymentDocument>(
  {
    userId: { type: String, required: true, index: true },
    billId: { type: String, required: true, index: true },
    dueDate: { type: Date, required: true },
    dueDateKey: { type: String, required: true, trim: true, maxlength: 16 },
    paidDate: { type: Date, default: null },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Bill payment amount must be integer minor units',
      },
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    expenseId: { type: String, default: null },
    status: {
      type: String,
      enum: BILL_PAYMENT_STATUSES,
      required: true,
      default: 'upcoming',
    },
    snoozedUntil: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'bill_payments',
  },
);

billPaymentSchema.index({ userId: 1, billId: 1, deletedAt: 1, dueDate: -1 });
billPaymentSchema.index({ userId: 1, status: 1, deletedAt: 1, dueDate: 1 });
billPaymentSchema.index(
  { userId: 1, billId: 1, dueDateKey: 1 },
  {
    unique: true,
    partialFilterExpression: { deletedAt: null },
  },
);

export const BillModel: Model<BillDocument> =
  (mongoose.models.Bill as Model<BillDocument> | undefined) ??
  mongoose.model<BillDocument>('Bill', billSchema);

export const BillPaymentModel: Model<BillPaymentDocument> =
  (mongoose.models.BillPayment as Model<BillPaymentDocument> | undefined) ??
  mongoose.model<BillPaymentDocument>('BillPayment', billPaymentSchema);

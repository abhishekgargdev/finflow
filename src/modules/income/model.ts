import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  INCOME_STATUSES,
  RECURRENCE_FREQUENCIES,
  type IncomeStatus,
  type RecurrenceFrequency,
} from '@/constants/income';

export interface IncomeAttachmentRecord {
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface IncomeRecurrenceRuleRecord {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: Date;
  endDate: Date | null;
  nextRunAt: Date | null;
}

export interface IncomeDocument {
  _id: Types.ObjectId;
  userId: string;
  accountId: string;
  categoryId: string;
  /** Strictly integer minor units (e.g. paise/cents). */
  amount: number;
  currency: CurrencyCode;
  date: Date;
  title: string;
  notes: string;
  tags: string[];
  attachments: IncomeAttachmentRecord[];
  isRecurring: boolean;
  recurrenceRule: IncomeRecurrenceRuleRecord | null;
  recurrenceParentId: string | null;
  /** Idempotency key for generated recurring occurrences: `${parentId}:${YYYY-MM-DD}`. */
  recurrenceOccurrenceKey: string | null;
  status: IncomeStatus;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema<IncomeAttachmentRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    mimeType: { type: String, trim: true, maxlength: 100 },
    sizeBytes: { type: Number, min: 0 },
  },
  { _id: false },
);

const recurrenceRuleSchema = new Schema<IncomeRecurrenceRuleRecord>(
  {
    frequency: {
      type: String,
      enum: RECURRENCE_FREQUENCIES,
      required: true,
    },
    interval: {
      type: Number,
      required: true,
      min: 1,
      max: 365,
      validate: {
        validator: Number.isInteger,
        message: 'Recurrence interval must be an integer',
      },
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    nextRunAt: { type: Date, default: null },
  },
  { _id: false },
);

const incomeSchema = new Schema<IncomeDocument>(
  {
    userId: { type: String, required: true, index: true },
    accountId: { type: String, required: true },
    categoryId: { type: String, required: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Income amount must be integer minor units',
      },
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    date: { type: Date, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    tags: { type: [String], default: [] },
    attachments: { type: [attachmentSchema], default: [] },
    isRecurring: { type: Boolean, default: false },
    recurrenceRule: { type: recurrenceRuleSchema, default: null },
    recurrenceParentId: { type: String, default: null },
    recurrenceOccurrenceKey: { type: String, default: null },
    status: {
      type: String,
      enum: INCOME_STATUSES,
      default: 'received',
    },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'incomes',
  },
);

// Compound indexes for all common user-scoped queries, filters, sorting, and cron execution
incomeSchema.index({ userId: 1, deletedAt: 1, date: -1 });
incomeSchema.index({ userId: 1, accountId: 1, deletedAt: 1, date: -1 });
incomeSchema.index({ userId: 1, categoryId: 1, deletedAt: 1, date: -1 });
incomeSchema.index({ userId: 1, tags: 1, deletedAt: 1, date: -1 });
incomeSchema.index({ userId: 1, deletedAt: 1, amount: -1 });
incomeSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });
incomeSchema.index({
  isRecurring: 1,
  deletedAt: 1,
  status: 1,
  'recurrenceRule.nextRunAt': 1,
});
incomeSchema.index(
  { userId: 1, recurrenceOccurrenceKey: 1 },
  {
    unique: true,
    partialFilterExpression: { recurrenceOccurrenceKey: { $type: 'string' } },
  },
);

export const IncomeModel: Model<IncomeDocument> =
  (mongoose.models.Income as Model<IncomeDocument> | undefined) ??
  mongoose.model<IncomeDocument>('Income', incomeSchema);

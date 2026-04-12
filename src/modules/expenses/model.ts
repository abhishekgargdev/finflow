import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  BUDGET_PERIODS,
  EXPENSE_LIMITS,
  PAYMENT_METHODS,
  type BudgetPeriod,
  type PaymentMethod,
} from '@/constants/expenses';
import { RECURRENCE_FREQUENCIES, type RecurrenceFrequency } from '@/constants/income';

export interface ExpenseAttachmentRecord {
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  mediaId?: string;
  publicId?: string;
  thumbnailUrl?: string;
}

export interface ExpenseRecurrenceRuleRecord {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: Date;
  endDate: Date | null;
  nextRunAt: Date | null;
}

export interface ExpenseDocument {
  _id: Types.ObjectId;
  userId: string;
  accountId: string;
  categoryId: string;
  subCategoryId: string | null;
  /** Strictly integer minor units (e.g. paise/cents). */
  amount: number;
  currency: CurrencyCode;
  date: Date;
  merchant: string;
  normalizedMerchant: string;
  notes: string;
  tags: string[];
  paymentMethod: PaymentMethod;
  attachments: ExpenseAttachmentRecord[];
  isRecurring: boolean;
  recurrenceRule: ExpenseRecurrenceRuleRecord | null;
  recurrenceParentId: string | null;
  /** Idempotency key for cron-generated occurrences: `${parentId}:${YYYY-MM-DD}`. */
  recurrenceOccurrenceKey: string | null;
  isSplit: boolean;
  groupExpenseId: string | null;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BudgetDocument {
  _id: Types.ObjectId;
  userId: string;
  /** Null represents an overall monthly spending cap across all categories. */
  categoryId: string | null;
  period: BudgetPeriod;
  /** Monthly spending cap strictly in integer minor units. */
  amount: number;
  /** Alert threshold percentage (default 80). */
  alertThreshold: number;
  /** YYYY-MM string tracking last month the threshold alert fired (prevents duplicate emails). */
  thresholdAlertSentMonth: string | null;
  /** YYYY-MM string tracking last month the 100% alert fired (prevents duplicate emails). */
  exceededAlertSentMonth: string | null;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema<ExpenseAttachmentRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    url: { type: String, required: true, trim: true, maxlength: 15_000_000 },
    mimeType: { type: String, trim: true, maxlength: 100 },
    sizeBytes: { type: Number, min: 0, max: EXPENSE_LIMITS.MAX_RECEIPT_BYTES },
    mediaId: { type: String, trim: true, maxlength: 120 },
    publicId: { type: String, trim: true, maxlength: 260 },
    thumbnailUrl: { type: String, trim: true, maxlength: 2000 },
  },
  { _id: false },
);

const recurrenceRuleSchema = new Schema<ExpenseRecurrenceRuleRecord>(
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

const expenseSchema = new Schema<ExpenseDocument>(
  {
    userId: { type: String, required: true, index: true },
    accountId: { type: String, required: true },
    categoryId: { type: String, required: true },
    subCategoryId: { type: String, default: null },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Expense amount must be integer minor units',
      },
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    date: { type: Date, required: true },
    merchant: {
      type: String,
      required: true,
      trim: true,
      maxlength: EXPENSE_LIMITS.MAX_MERCHANT_LENGTH,
    },
    normalizedMerchant: {
      type: String,
      required: true,
      trim: true,
      maxlength: EXPENSE_LIMITS.MAX_MERCHANT_LENGTH,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: EXPENSE_LIMITS.MAX_NOTES_LENGTH,
      default: '',
    },
    tags: { type: [String], default: [] },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'upi',
    },
    attachments: { type: [attachmentSchema], default: [] },
    isRecurring: { type: Boolean, default: false },
    recurrenceRule: { type: recurrenceRuleSchema, default: null },
    recurrenceParentId: { type: String, default: null },
    recurrenceOccurrenceKey: { type: String, default: null },
    isSplit: { type: Boolean, default: false },
    groupExpenseId: { type: String, default: null },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'expenses',
  },
);

// Compound indexes for all common user-scoped queries, summaries, merchant suggestions, and cron
expenseSchema.index({ userId: 1, deletedAt: 1, date: -1 });
expenseSchema.index({ userId: 1, accountId: 1, deletedAt: 1, date: -1 });
expenseSchema.index({ userId: 1, categoryId: 1, deletedAt: 1, date: -1 });
expenseSchema.index({ userId: 1, paymentMethod: 1, deletedAt: 1, date: -1 });
expenseSchema.index({ userId: 1, tags: 1, deletedAt: 1, date: -1 });
expenseSchema.index({ userId: 1, normalizedMerchant: 1, deletedAt: 1, date: -1 });
expenseSchema.index({ userId: 1, deletedAt: 1, amount: -1 });
expenseSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });
expenseSchema.index({
  isRecurring: 1,
  deletedAt: 1,
  'recurrenceRule.nextRunAt': 1,
});
expenseSchema.index(
  { userId: 1, recurrenceOccurrenceKey: 1 },
  {
    unique: true,
    partialFilterExpression: { recurrenceOccurrenceKey: { $type: 'string' } },
  },
);

const budgetSchema = new Schema<BudgetDocument>(
  {
    userId: { type: String, required: true, index: true },
    categoryId: { type: String, default: null },
    period: {
      type: String,
      enum: BUDGET_PERIODS,
      default: 'monthly',
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Budget amount must be integer minor units',
      },
    },
    alertThreshold: {
      type: Number,
      required: true,
      min: EXPENSE_LIMITS.MIN_BUDGET_ALERT_THRESHOLD,
      max: EXPENSE_LIMITS.MAX_BUDGET_ALERT_THRESHOLD,
      default: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
      validate: {
        validator: Number.isInteger,
        message: 'Alert threshold must be an integer percentage',
      },
    },
    thresholdAlertSentMonth: { type: String, default: null },
    exceededAlertSentMonth: { type: String, default: null },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'budgets',
  },
);

budgetSchema.index({ userId: 1, deletedAt: 1, period: 1 });
budgetSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });
budgetSchema.index(
  { userId: 1, categoryId: 1, period: 1 },
  {
    unique: true,
    partialFilterExpression: { deletedAt: null },
  },
);

export const ExpenseModel: Model<ExpenseDocument> =
  (mongoose.models.Expense as Model<ExpenseDocument> | undefined) ??
  mongoose.model<ExpenseDocument>('Expense', expenseSchema);

export const BudgetModel: Model<BudgetDocument> =
  (mongoose.models.Budget as Model<BudgetDocument> | undefined) ??
  mongoose.model<BudgetDocument>('Budget', budgetSchema);

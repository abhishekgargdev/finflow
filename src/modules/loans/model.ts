import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  LOAN_DIRECTIONS,
  LOAN_EMI_FREQUENCIES,
  LOAN_INTEREST_TYPES,
  LOAN_PAYMENT_TYPES,
  LOAN_STATUSES,
  type LoanDirection,
  type LoanEmiFrequency,
  type LoanInterestType,
  type LoanPaymentType,
  type LoanStatus,
} from '@/constants/loans';
import type { LoanAttachmentDTO } from '@/modules/loans/schema';

export interface LoanCounterpartyRecord {
  name: string;
  normalizedName: string;
  phone: string | null;
  email: string | null;
}

export interface LoanEmiRecord {
  amount: number;
  frequency: LoanEmiFrequency;
  totalInstallments: number;
}

export interface LoanDocument {
  _id: Types.ObjectId | string;
  userId: string;
  direction: LoanDirection;
  counterparty: LoanCounterpartyRecord;
  principal: number;
  currency: CurrencyCode;
  interestType: LoanInterestType;
  interestRate: number;
  startDate: Date;
  dueDate: Date | null;
  status: LoanStatus;
  emi: LoanEmiRecord | null;
  notes: string;
  attachments: LoanAttachmentDTO[];
  notifyCounterpartyOnOverdue: boolean;
  lastOverdueNotifiedAt: Date | null;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoanPaymentDocument {
  _id: Types.ObjectId | string;
  userId: string;
  loanId: string;
  amount: number;
  date: Date;
  accountId: string | null;
  type: LoanPaymentType;
  notes: string;
  linkedTransactionKind: 'income' | 'expense' | null;
  linkedTransactionId: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoanNotificationDocument {
  _id: Types.ObjectId | string;
  userId: string;
  loanId: string;
  idempotencyKey: string;
  counterpartyName: string;
  direction: LoanDirection;
  title: string;
  message: string;
  outstandingMinor: number;
  currency: CurrencyCode;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSubSchema = new Schema<LoanAttachmentDTO>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    size: { type: Number, required: false },
    mimeType: { type: String, required: false, trim: true },
  },
  { _id: false },
);

const counterpartySubSchema = new Schema<LoanCounterpartyRecord>(
  {
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, default: null, trim: true },
    email: { type: String, default: null, trim: true, lowercase: true },
  },
  { _id: false },
);

const emiSubSchema = new Schema<LoanEmiRecord>(
  {
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'EMI amount must be stored as integer minor units',
      },
    },
    frequency: { type: String, enum: LOAN_EMI_FREQUENCIES, default: 'monthly' },
    totalInstallments: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const loanSchema = new Schema<LoanDocument>(
  {
    userId: { type: String, required: true, index: true },
    direction: { type: String, enum: LOAN_DIRECTIONS, required: true },
    counterparty: { type: counterpartySubSchema, required: true },
    principal: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Principal must be stored as integer minor units',
      },
    },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: DEFAULT_CURRENCY },
    interestType: { type: String, enum: LOAN_INTEREST_TYPES, default: 'none' },
    interestRate: { type: Number, default: 0, min: 0, max: 200 },
    startDate: { type: Date, required: true },
    dueDate: { type: Date, default: null },
    status: { type: String, enum: LOAN_STATUSES, default: 'active' },
    emi: { type: emiSubSchema, default: null },
    notes: { type: String, default: '', trim: true },
    attachments: { type: [attachmentSubSchema], default: [] },
    notifyCounterpartyOnOverdue: { type: Boolean, default: false },
    lastOverdueNotifiedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'loans',
    timestamps: true,
  },
);

loanSchema.index({ userId: 1, deletedAt: 1, direction: 1, status: 1 });
loanSchema.index({ userId: 1, deletedAt: 1, 'counterparty.normalizedName': 1 });
loanSchema.index({ deletedAt: 1, status: 1, dueDate: 1 });
loanSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

const loanPaymentSchema = new Schema<LoanPaymentDocument>(
  {
    userId: { type: String, required: true, index: true },
    loanId: { type: String, required: true, index: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Payment amount must be stored as integer minor units',
      },
    },
    date: { type: Date, required: true },
    accountId: { type: String, default: null },
    type: { type: String, enum: LOAN_PAYMENT_TYPES, default: 'full' },
    notes: { type: String, default: '', trim: true },
    linkedTransactionKind: { type: String, enum: ['income', 'expense', null], default: null },
    linkedTransactionId: { type: String, default: null },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'loan_payments',
    timestamps: true,
  },
);

loanPaymentSchema.index({ userId: 1, loanId: 1, deletedAt: 1, date: -1 });

const loanNotificationSchema = new Schema<LoanNotificationDocument>(
  {
    userId: { type: String, required: true, index: true },
    loanId: { type: String, required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    counterpartyName: { type: String, required: true, trim: true },
    direction: { type: String, enum: LOAN_DIRECTIONS, required: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    outstandingMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Outstanding amount must be integer minor units',
      },
    },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: DEFAULT_CURRENCY },
    isRead: { type: Boolean, default: false },
  },
  {
    collection: 'loan_notifications',
    timestamps: true,
  },
);

loanNotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const LoanModel: Model<LoanDocument> =
  (mongoose.models.Loan as Model<LoanDocument>) || mongoose.model<LoanDocument>('Loan', loanSchema);

export const LoanPaymentModel: Model<LoanPaymentDocument> =
  (mongoose.models.LoanPayment as Model<LoanPaymentDocument>) ||
  mongoose.model<LoanPaymentDocument>('LoanPayment', loanPaymentSchema);

export const LoanNotificationModel: Model<LoanNotificationDocument> =
  (mongoose.models.LoanNotification as Model<LoanNotificationDocument>) ||
  mongoose.model<LoanNotificationDocument>('LoanNotification', loanNotificationSchema);

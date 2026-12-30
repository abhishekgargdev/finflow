import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  IMPORT_ENTITY_TYPES,
  IMPORT_JOB_STATUSES,
  type ImportEntityType,
  type ImportJobStatus,
} from '@/constants/import-export';
import type { SoftDeletableDocument } from '@/lib/base-repository';

export const IMPORT_RECORD_COLLECTIONS = [
  'accounts',
  'transfers',
  'balance_adjustments',
  'categories',
  'tags',
  'incomes',
  'expenses',
  'budgets',
  'bills',
  'bill_payments',
  'loans',
  'loan_payments',
  'investment_holdings',
  'investment_transactions',
  'investment_watchlists',
  'assets',
  'liabilities',
  'net_worth_snapshots',
  'financial_goals',
] as const;

export type ImportRecordCollection = (typeof IMPORT_RECORD_COLLECTIONS)[number];

export interface ImportedRecordRef {
  collection: ImportRecordCollection;
  recordId: string;
  accountId: string | null;
  /** Balance delta applied to accountId when this record was imported; negated on undo. */
  balanceDeltaMinor: number;
}

export interface ImportJobCounts {
  total: number;
  imported: number;
  overwritten: number;
  skipped: number;
  failed: number;
}

export interface ImportJobDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'json';
  targetType: ImportEntityType | 'backup';
  status: ImportJobStatus;
  counts: ImportJobCounts;
  importedRecords: ImportedRecordRef[];
  createdAccountIds: string[];
  createdCategoryIds: string[];
  undoneAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const importedRecordRefSchema = new Schema<ImportedRecordRef>(
  {
    collection: { type: String, enum: IMPORT_RECORD_COLLECTIONS, required: true },
    recordId: { type: String, required: true },
    accountId: { type: String, default: null },
    balanceDeltaMinor: { type: Number, default: 0 },
  },
  { _id: false },
);

const importJobCountsSchema = new Schema<ImportJobCounts>(
  {
    total: { type: Number, required: true, min: 0 },
    imported: { type: Number, required: true, min: 0 },
    overwritten: { type: Number, required: true, min: 0, default: 0 },
    skipped: { type: Number, required: true, min: 0 },
    failed: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const importJobSchema = new Schema<ImportJobDocument>(
  {
    userId: { type: String, required: true, index: true },
    fileName: { type: String, required: true, trim: true, maxlength: 180 },
    fileType: { type: String, enum: ['xlsx', 'csv', 'json'], required: true },
    targetType: {
      type: String,
      enum: [...IMPORT_ENTITY_TYPES, 'backup'],
      required: true,
    },
    status: {
      type: String,
      enum: IMPORT_JOB_STATUSES,
      default: 'completed',
    },
    counts: { type: importJobCountsSchema, required: true },
    importedRecords: { type: [importedRecordRefSchema], default: [] },
    createdAccountIds: { type: [String], default: [] },
    createdCategoryIds: { type: [String], default: [] },
    undoneAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'import_jobs',
  },
);

importJobSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
importJobSchema.index({ userId: 1, targetType: 1, status: 1, deletedAt: 1 });

export const ImportJobModel: Model<ImportJobDocument> =
  (mongoose.models.ImportJob as Model<ImportJobDocument> | undefined) ??
  mongoose.model<ImportJobDocument>('ImportJob', importJobSchema);

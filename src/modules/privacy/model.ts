import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { CONSENT_DOCUMENT_TYPES, type ConsentDocumentType } from '@/constants/privacy';

export interface ConsentRecordDocument extends Document {
  userId: string;
  documentType: ConsentDocumentType;
  version: string;
  accepted: boolean;
  preferences: { essential: boolean; analytics: boolean } | null;
  ipHash: string | null;
  userAgent: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const consentRecordSchema = new Schema<ConsentRecordDocument>(
  {
    userId: { type: String, required: true, index: true },
    documentType: { type: String, enum: CONSENT_DOCUMENT_TYPES, required: true },
    version: { type: String, required: true, trim: true, maxlength: 40 },
    accepted: { type: Boolean, required: true },
    preferences: {
      type: {
        essential: { type: Boolean, default: true },
        analytics: { type: Boolean, default: false },
      },
      default: null,
      _id: false,
    },
    ipHash: { type: String, default: null, maxlength: 128 },
    userAgent: { type: String, default: null, maxlength: 300 },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'consent_records',
  },
);

consentRecordSchema.index({ userId: 1, documentType: 1, createdAt: -1 });

export const ConsentRecordModel: Model<ConsentRecordDocument> =
  (mongoose.models.ConsentRecord as Model<ConsentRecordDocument> | undefined) ??
  mongoose.model<ConsentRecordDocument>('ConsentRecord', consentRecordSchema);

export interface AccountDeletionRequestDocument extends Document {
  userId: string;
  userEmail: string;
  reason: string | null;
  scheduledPurgeAt: Date;
  cancelTokenHash: string;
  cancelledAt: Date | null;
  purgedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const accountDeletionRequestSchema = new Schema<AccountDeletionRequestDocument>(
  {
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, required: true, trim: true, maxlength: 200 },
    reason: { type: String, default: null, maxlength: 500 },
    scheduledPurgeAt: { type: Date, required: true },
    cancelTokenHash: { type: String, required: true, unique: true },
    cancelledAt: { type: Date, default: null },
    purgedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'account_deletion_requests',
  },
);

accountDeletionRequestSchema.index({ userId: 1, cancelledAt: 1, purgedAt: 1 });
accountDeletionRequestSchema.index({ scheduledPurgeAt: 1, cancelledAt: 1, purgedAt: 1 });

export const AccountDeletionRequestModel: Model<AccountDeletionRequestDocument> =
  (mongoose.models.AccountDeletionRequest as Model<AccountDeletionRequestDocument> | undefined) ??
  mongoose.model<AccountDeletionRequestDocument>(
    'AccountDeletionRequest',
    accountDeletionRequestSchema,
  );

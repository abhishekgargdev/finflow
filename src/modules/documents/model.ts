import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_LIMITS,
  DOCUMENT_LINKED_ENTITY_TYPES,
  DOCUMENT_STORAGE_PROVIDERS,
  DOCUMENT_TYPES,
  type DocumentAllowedMimeType,
  type DocumentLinkedEntityType,
  type DocumentStorageProviderName,
  type DocumentType,
} from '@/constants/documents';

export interface DocumentLinkedEntity {
  type: DocumentLinkedEntityType;
  id: string;
}

export interface DocumentFileMeta {
  url: string;
  storageKey: string;
  storageProvider: DocumentStorageProviderName;
  name: string;
  size: number;
  mimeType: DocumentAllowedMimeType;
  mediaId?: string;
  publicId?: string;
  thumbnailUrl?: string | null;
}

export interface FinancialDocumentRecord {
  _id: Types.ObjectId;
  userId: string;
  title: string;
  type: DocumentType;
  tags: string[];
  linkedEntity: DocumentLinkedEntity | null;
  file: DocumentFileMeta;
  expiryDate: Date | null;
  expiryReminderSentAt: Date | null;
  notes: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const linkedEntitySchema = new Schema<DocumentLinkedEntity>(
  {
    type: {
      type: String,
      enum: DOCUMENT_LINKED_ENTITY_TYPES,
      required: true,
    },
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
  },
  { _id: false },
);

const fileMetaSchema = new Schema<DocumentFileMeta>(
  {
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    storageKey: { type: String, required: true, trim: true, maxlength: 512 },
    storageProvider: {
      type: String,
      enum: DOCUMENT_STORAGE_PROVIDERS,
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    size: {
      type: Number,
      required: true,
      min: 1,
      max: DOCUMENT_LIMITS.MAX_FILE_BYTES,
    },
    mimeType: {
      type: String,
      enum: DOCUMENT_ALLOWED_MIME_TYPES,
      required: true,
    },
    mediaId: { type: String, trim: true, maxlength: 120 },
    publicId: { type: String, trim: true, maxlength: 260 },
    thumbnailUrl: { type: String, default: null, trim: true, maxlength: 2048 },
  },
  { _id: false },
);

const documentSchema = new Schema<FinancialDocumentRecord>(
  {
    userId: { type: String, required: true, index: true },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: DOCUMENT_LIMITS.MAX_TITLE_LENGTH,
    },
    type: {
      type: String,
      enum: DOCUMENT_TYPES,
      required: true,
      default: 'other',
    },
    tags: {
      type: [String],
      default: [],
    },
    linkedEntity: {
      type: linkedEntitySchema,
      default: null,
    },
    file: {
      type: fileMetaSchema,
      required: true,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    expiryReminderSentAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: DOCUMENT_LIMITS.MAX_NOTES_LENGTH,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'documents',
  },
);

documentSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
documentSchema.index({ userId: 1, type: 1, deletedAt: 1 });
documentSchema.index({ userId: 1, tags: 1, deletedAt: 1 });
documentSchema.index({ userId: 1, 'linkedEntity.type': 1, 'linkedEntity.id': 1, deletedAt: 1 });
documentSchema.index({ deletedAt: 1, expiryDate: 1 });

export const DocumentModel: Model<FinancialDocumentRecord> =
  (mongoose.models.Document as Model<FinancialDocumentRecord> | undefined) ??
  mongoose.model<FinancialDocumentRecord>('Document', documentSchema);

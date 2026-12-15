import mongoose, { Schema, type Model } from 'mongoose';
import {
  MEDIA_DELIVERY_TYPES,
  MEDIA_LINKED_ENTITY_TYPES,
  MEDIA_STATUSES,
  MEDIA_UPLOAD_KINDS,
  type MediaDeliveryType,
  type MediaLinkedEntityType,
  type MediaStatus,
  type MediaUploadKind,
} from '@/constants/media';
import type { SoftDeletableDocument } from '@/lib/base-repository';
import { workspaceAuditPlugin } from '@/lib/mongoose-plugins';

export interface MediaDocument extends SoftDeletableDocument {
  _id: mongoose.Types.ObjectId;
  userId: string;
  workspaceId: string;
  kind: MediaUploadKind;
  publicId: string;
  folder: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: MediaDeliveryType;
  format: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  originalName: string;
  localDataUrl: string | null;
  linkedEntity: {
    entityType: MediaLinkedEntityType;
    entityId: string;
  } | null;
  status: MediaStatus;
  temporary: boolean;
  expiresAt: Date | null;
  deletionAttempts: number;
  lastDeletionError: string | null;
  nextDeletionRetryAt: Date | null;
  createdBy?: string | null;
  updatedBy?: string | null;
  deletedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const MediaSchema = new Schema<MediaDocument>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    kind: { type: String, enum: MEDIA_UPLOAD_KINDS, required: true, index: true },
    publicId: { type: String, required: true, trim: true },
    folder: { type: String, required: true, trim: true },
    resourceType: { type: String, enum: ['image', 'raw', 'video'], required: true, default: 'image' },
    deliveryType: { type: String, enum: MEDIA_DELIVERY_TYPES, required: true, default: 'authenticated' },
    format: { type: String, required: true, trim: true, lowercase: true },
    mimeType: { type: String, required: true, trim: true },
    bytes: { type: Number, required: true, min: 1 },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    originalName: { type: String, required: true, trim: true },
    localDataUrl: { type: String, default: null },
    linkedEntity: {
      type: {
        entityType: { type: String, enum: MEDIA_LINKED_ENTITY_TYPES, required: true },
        entityId: { type: String, required: true, trim: true },
      },
      default: null,
    },
    status: { type: String, enum: MEDIA_STATUSES, default: 'active', index: true },
    temporary: { type: Boolean, default: false, index: true },
    expiresAt: { type: Date, default: null, index: true },
    deletionAttempts: { type: Number, default: 0, min: 0 },
    lastDeletionError: { type: String, default: null },
    nextDeletionRetryAt: { type: Date, default: null, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

MediaSchema.plugin(workspaceAuditPlugin);
MediaSchema.index({ publicId: 1 }, { unique: true });
MediaSchema.index({ workspaceId: 1, kind: 1, deletedAt: 1, createdAt: -1 });
MediaSchema.index({ workspaceId: 1, 'linkedEntity.entityType': 1, 'linkedEntity.entityId': 1 });
MediaSchema.index({ status: 1, nextDeletionRetryAt: 1 });
MediaSchema.index({ temporary: 1, expiresAt: 1, deletedAt: 1 });

export const MediaModel: Model<MediaDocument> =
  (mongoose.models.Media as Model<MediaDocument> | undefined) ??
  mongoose.model<MediaDocument>('Media', MediaSchema);

export type MediaIntentStatus = 'pending' | 'registered' | 'expired' | 'cleaned';

export interface MediaUploadIntentDocument extends SoftDeletableDocument {
  _id: mongoose.Types.ObjectId;
  userId: string;
  workspaceId: string;
  kind: MediaUploadKind;
  folder: string;
  publicId: string;
  resourceType: 'image' | 'raw' | 'auto';
  deliveryType: MediaDeliveryType;
  expectedFormat: string;
  expectedMimeType: string;
  expectedMaxBytes: number;
  originalName: string;
  status: MediaIntentStatus;
  registeredMediaId: string | null;
  expiresAt: Date;
  deletedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const MediaUploadIntentSchema = new Schema<MediaUploadIntentDocument>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    kind: { type: String, enum: MEDIA_UPLOAD_KINDS, required: true },
    folder: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    resourceType: { type: String, enum: ['image', 'raw', 'auto'], required: true },
    deliveryType: { type: String, enum: MEDIA_DELIVERY_TYPES, required: true },
    expectedFormat: { type: String, required: true, trim: true, lowercase: true },
    expectedMimeType: { type: String, required: true, trim: true },
    expectedMaxBytes: { type: Number, required: true, min: 1 },
    originalName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending', 'registered', 'expired', 'cleaned'],
      default: 'pending',
      index: true,
    },
    registeredMediaId: { type: String, default: null },
    expiresAt: { type: Date, required: true, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

MediaUploadIntentSchema.plugin(workspaceAuditPlugin);
MediaUploadIntentSchema.index({ publicId: 1 }, { unique: true });
MediaUploadIntentSchema.index({ status: 1, createdAt: 1 });

export const MediaUploadIntentModel: Model<MediaUploadIntentDocument> =
  (mongoose.models.MediaUploadIntent as Model<MediaUploadIntentDocument> | undefined) ??
  mongoose.model<MediaUploadIntentDocument>('MediaUploadIntent', MediaUploadIntentSchema);

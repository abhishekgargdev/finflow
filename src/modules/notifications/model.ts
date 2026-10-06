import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  NOTIFICATION_DELIVERY_STATUSES,
  NOTIFICATION_LIMITS,
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPES,
  type NotificationDeliveryStatus,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/notifications';

// Re-export PushSubscriptionModel so the Notifications module owns push subscription access
// without duplicating Mongoose model registration.
export {
  PushSubscriptionModel,
  type PushSubscriptionDocument,
} from '@/modules/settings/model';

export interface NotificationDeliveryLog {
  inApp: boolean;
  email: NotificationDeliveryStatus;
  push: Exclude<NotificationDeliveryStatus, 'batched'>;
}

export interface NotificationDocument extends Document {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  severity: NotificationSeverity;
  readAt: Date | null;
  dedupeKey: string | null;
  channels: NotificationDeliveryLog;
  emailDigestedAt: Date | null;
  metadata: Record<string, string | number | boolean | null>;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const deliveryLogSchema = new Schema<NotificationDeliveryLog>(
  {
    inApp: { type: Boolean, default: true },
    email: {
      type: String,
      enum: NOTIFICATION_DELIVERY_STATUSES,
      default: 'skipped',
    },
    push: {
      type: String,
      enum: ['sent', 'skipped', 'failed'],
      default: 'skipped',
    },
  },
  { _id: false },
);

const notificationSchema = new Schema<NotificationDocument>(
  {
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: NOTIFICATION_TYPES,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: NOTIFICATION_LIMITS.MAX_TITLE_LENGTH,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: NOTIFICATION_LIMITS.MAX_BODY_LENGTH,
    },
    link: {
      type: String,
      default: null,
      trim: true,
      maxlength: NOTIFICATION_LIMITS.MAX_LINK_LENGTH,
    },
    severity: {
      type: String,
      required: true,
      enum: NOTIFICATION_SEVERITIES,
      default: 'info',
    },
    readAt: { type: Date, default: null },
    dedupeKey: {
      type: String,
      default: null,
      trim: true,
      maxlength: NOTIFICATION_LIMITS.MAX_DEDUPE_KEY_LENGTH,
    },
    channels: {
      type: deliveryLogSchema,
      default: () => ({ inApp: true, email: 'skipped', push: 'skipped' }),
    },
    emailDigestedAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: () => ({}) },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'notifications',
  },
);

// Primary feed & unread list indexes
notificationSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, deletedAt: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, deletedAt: 1, type: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, deletedAt: 1, severity: 1, createdAt: -1 });

// Prevent duplicate alerts per user when a dedupeKey is provided
notificationSchema.index(
  { userId: 1, dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      deletedAt: null,
      dedupeKey: { $type: 'string' },
    },
  },
);

// Fast lookup for daily digest cron batching
notificationSchema.index({
  'channels.email': 1,
  emailDigestedAt: 1,
  deletedAt: 1,
  createdAt: -1,
});

export const NotificationModel: Model<NotificationDocument> =
  (mongoose.models.Notification as Model<NotificationDocument> | undefined) ??
  mongoose.model<NotificationDocument>('Notification', notificationSchema);

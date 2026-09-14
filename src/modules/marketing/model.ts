import mongoose, { Schema, type Model, type Types } from 'mongoose';

export type ContactMessageStatus = 'new' | 'reviewed' | 'replied';

export interface ContactMessageDocument {
  _id: Types.ObjectId;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  ipAddress: string;
  userAgent: string;
  acknowledgementSent: boolean;
  ownerNotified: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type SubscriberStatus = 'pending' | 'active' | 'unsubscribed';

export interface SubscriberDocument {
  _id: Types.ObjectId;
  email: string;
  status: SubscriberStatus;
  source: 'footer' | 'landing' | 'blog';
  confirmTokenHash: string | null;
  confirmTokenExpiresAt: Date | null;
  unsubscribeTokenHash: string;
  confirmedAt: Date | null;
  unsubscribedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const contactMessageSchema = new Schema<ContactMessageDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    status: { type: String, enum: ['new', 'reviewed', 'replied'], default: 'new', index: true },
    ipAddress: { type: String, default: '127.0.0.1' },
    userAgent: { type: String, default: '' },
    acknowledgementSent: { type: Boolean, default: false },
    ownerNotified: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null, index: true },
  },
  {
    timestamps: true,
    collection: 'contact_messages',
  },
);

contactMessageSchema.index({ createdAt: -1 });
contactMessageSchema.index({ email: 1, createdAt: -1 });

const subscriberSchema = new Schema<SubscriberDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'active', 'unsubscribed'],
      default: 'pending',
      index: true,
    },
    source: {
      type: String,
      enum: ['footer', 'landing', 'blog'],
      default: 'footer',
    },
    confirmTokenHash: { type: String, default: null, index: true },
    confirmTokenExpiresAt: { type: Date, default: null },
    unsubscribeTokenHash: { type: String, required: true, index: true },
    confirmedAt: { type: Date, default: null },
    unsubscribedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null, index: true },
  },
  {
    timestamps: true,
    collection: 'subscribers',
  },
);

subscriberSchema.index({ status: 1, createdAt: -1 });

export const ContactMessageModel: Model<ContactMessageDocument> =
  (mongoose.models.ContactMessage as Model<ContactMessageDocument> | undefined) ??
  mongoose.model<ContactMessageDocument>('ContactMessage', contactMessageSchema);

export const SubscriberModel: Model<SubscriberDocument> =
  (mongoose.models.Subscriber as Model<SubscriberDocument> | undefined) ??
  mongoose.model<SubscriberDocument>('Subscriber', subscriberSchema);

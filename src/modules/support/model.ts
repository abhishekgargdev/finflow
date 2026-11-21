import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  type FeedbackStatus,
  type FeedbackType,
} from '@/constants/support';

export interface HelpArticleVoteDocument extends Document {
  userId: string;
  slug: string;
  helpful: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const helpArticleVoteSchema = new Schema<HelpArticleVoteDocument>(
  {
    userId: { type: String, required: true, index: true },
    slug: { type: String, required: true, trim: true, maxlength: 100 },
    helpful: { type: Boolean, required: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'help_article_votes',
  },
);

helpArticleVoteSchema.index({ userId: 1, slug: 1 }, { unique: true });
helpArticleVoteSchema.index({ slug: 1, helpful: 1, deletedAt: 1 });

export const HelpArticleVoteModel: Model<HelpArticleVoteDocument> =
  (mongoose.models.HelpArticleVote as Model<HelpArticleVoteDocument> | undefined) ??
  mongoose.model<HelpArticleVoteDocument>('HelpArticleVote', helpArticleVoteSchema);

export interface FeedbackScreenshotSubdoc {
  name: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  provider: 'base64' | 'vercel_blob';
}

export interface FeedbackDocument extends Document {
  userId: string;
  userEmail: string;
  userName: string;
  type: FeedbackType;
  message: string;
  currentPage: string;
  appVersion: string;
  userAgent: string | null;
  screenshot: FeedbackScreenshotSubdoc | null;
  status: FeedbackStatus;
  emailSentAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const feedbackScreenshotSchema = new Schema<FeedbackScreenshotSubdoc>(
  {
    name: { type: String, required: true, maxlength: 120 },
    url: { type: String, required: true },
    mimeType: { type: String, required: true, maxlength: 60 },
    sizeBytes: { type: Number, required: true, min: 1 },
    provider: { type: String, enum: ['base64', 'vercel_blob'], required: true },
  },
  { _id: false },
);

const feedbackSchema = new Schema<FeedbackDocument>(
  {
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, required: true, trim: true, maxlength: 200 },
    userName: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: FEEDBACK_TYPES, required: true },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    currentPage: { type: String, required: true, trim: true, maxlength: 300 },
    appVersion: { type: String, required: true, trim: true, maxlength: 40 },
    userAgent: { type: String, default: null, maxlength: 300 },
    screenshot: { type: feedbackScreenshotSchema, default: null },
    status: { type: String, enum: FEEDBACK_STATUSES, default: 'new' },
    emailSentAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'feedback',
  },
);

feedbackSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
feedbackSchema.index({ status: 1, type: 1, createdAt: -1 });

export const FeedbackModel: Model<FeedbackDocument> =
  (mongoose.models.Feedback as Model<FeedbackDocument> | undefined) ??
  mongoose.model<FeedbackDocument>('Feedback', feedbackSchema);

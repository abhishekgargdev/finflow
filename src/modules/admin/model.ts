import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  ANNOUNCEMENT_SEVERITIES,
  CRON_RUN_STATUSES,
  DEFAULT_FEATURE_FLAGS,
  EMAIL_LOG_STATUSES,
  type AnnouncementSeverity,
  type CronRunStatus,
  type EmailLogStatus,
} from '@/constants/admin';
import type { AiProviderName } from '@/constants/advisor';

export interface FeatureFlagsDocument extends Document {
  key: 'global';
  showPricingPage: boolean;
  signupsOpen: boolean;
  aiEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const featureFlagsSchema = new Schema<FeatureFlagsDocument>(
  {
    key: { type: String, enum: ['global'], required: true, unique: true, default: 'global' },
    showPricingPage: { type: Boolean, default: DEFAULT_FEATURE_FLAGS.showPricingPage },
    signupsOpen: { type: Boolean, default: DEFAULT_FEATURE_FLAGS.signupsOpen },
    aiEnabled: { type: Boolean, default: DEFAULT_FEATURE_FLAGS.aiEnabled },
    maintenanceMode: { type: Boolean, default: DEFAULT_FEATURE_FLAGS.maintenanceMode },
    maintenanceMessage: {
      type: String,
      default: DEFAULT_FEATURE_FLAGS.maintenanceMessage,
      maxlength: 320,
    },
    updatedBy: { type: String, default: null },
  },
  {
    timestamps: true,
    collection: 'system_feature_flags',
  },
);

export const FeatureFlagsModel: Model<FeatureFlagsDocument> =
  (mongoose.models.FeatureFlags as Model<FeatureFlagsDocument> | undefined) ??
  mongoose.model<FeatureFlagsDocument>('FeatureFlags', featureFlagsSchema);

export interface AnnouncementDocument extends Document {
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  ctaLabel: string | null;
  ctaUrl: string | null;
  active: boolean;
  dismissible: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  createdBy: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<AnnouncementDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    severity: { type: String, enum: ANNOUNCEMENT_SEVERITIES, default: 'info' },
    ctaLabel: { type: String, default: null, maxlength: 40 },
    ctaUrl: { type: String, default: null, maxlength: 300 },
    active: { type: Boolean, default: true, index: true },
    dismissible: { type: Boolean, default: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    createdBy: { type: String, required: true },
    deletedAt: { type: Date, default: null, index: true },
  },
  {
    timestamps: true,
    collection: 'system_announcements',
  },
);

announcementSchema.index({ active: 1, deletedAt: 1, createdAt: -1 });

export const AnnouncementModel: Model<AnnouncementDocument> =
  (mongoose.models.Announcement as Model<AnnouncementDocument> | undefined) ??
  mongoose.model<AnnouncementDocument>('Announcement', announcementSchema);

export interface EmailLogDocument extends Document {
  to: string;
  subject: string;
  template: string;
  status: EmailLogStatus;
  messageId: string | null;
  errorMessage: string | null;
  retryCount: number;
  lastAttemptAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const emailLogSchema = new Schema<EmailLogDocument>(
  {
    to: { type: String, required: true, trim: true, maxlength: 240 },
    subject: { type: String, required: true, trim: true, maxlength: 240 },
    template: { type: String, default: 'transactional', maxlength: 80 },
    status: { type: String, enum: EMAIL_LOG_STATUSES, required: true, index: true },
    messageId: { type: String, default: null, maxlength: 200 },
    errorMessage: { type: String, default: null, maxlength: 500 },
    retryCount: { type: Number, default: 0, min: 0 },
    lastAttemptAt: { type: Date, default: () => new Date() },
  },
  {
    timestamps: true,
    collection: 'email_logs',
  },
);

emailLogSchema.index({ createdAt: -1 });
emailLogSchema.index({ status: 1, createdAt: -1 });

export const EmailLogModel: Model<EmailLogDocument> =
  (mongoose.models.EmailLog as Model<EmailLogDocument> | undefined) ??
  mongoose.model<EmailLogDocument>('EmailLog', emailLogSchema);

export interface CronJobRunDocument extends Document {
  jobKey: string;
  path: string;
  schedule: string;
  status: CronRunStatus;
  trigger: 'cron' | 'manual';
  triggeredBy: string | null;
  durationMs: number;
  summary: string | null;
  errorMessage: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  createdAt: Date;
}

const cronJobRunSchema = new Schema<CronJobRunDocument>(
  {
    jobKey: { type: String, required: true, trim: true, maxlength: 60, index: true },
    path: { type: String, required: true, trim: true, maxlength: 120 },
    schedule: { type: String, required: true, trim: true, maxlength: 40 },
    status: { type: String, enum: CRON_RUN_STATUSES, required: true },
    trigger: { type: String, enum: ['cron', 'manual'], required: true },
    triggeredBy: { type: String, default: null },
    durationMs: { type: Number, default: 0, min: 0 },
    summary: { type: String, default: null, maxlength: 400 },
    errorMessage: { type: String, default: null, maxlength: 500 },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'cron_job_runs',
  },
);

cronJobRunSchema.index({ jobKey: 1, startedAt: -1 });
cronJobRunSchema.index({ startedAt: -1 });

export const CronJobRunModel: Model<CronJobRunDocument> =
  (mongoose.models.CronJobRun as Model<CronJobRunDocument> | undefined) ??
  mongoose.model<CronJobRunDocument>('CronJobRun', cronJobRunSchema);

export interface AiUsageLogDocument extends Document {
  userId: string | null;
  provider: AiProviderName;
  aiModel: string;
  operation: 'generate' | 'stream' | 'generateJSON';
  status: 'success' | 'failed' | 'cached';
  keyIndex: number | null;
  durationMs: number;
  estimatedCostUsd: number;
  errorMessage: string | null;
  monthKey: string;
  createdAt: Date;
}

const aiUsageLogSchema = new Schema<AiUsageLogDocument>(
  {
    userId: { type: String, default: null, index: true },
    provider: { type: String, enum: ['gemini', 'grok', 'nvidia'], required: true, index: true },
    aiModel: { type: String, required: true, maxlength: 100 },
    operation: { type: String, enum: ['generate', 'stream', 'generateJSON'], required: true },
    status: { type: String, enum: ['success', 'failed', 'cached'], required: true },
    keyIndex: { type: Number, default: null },
    durationMs: { type: Number, default: 0, min: 0 },
    estimatedCostUsd: { type: Number, default: 0, min: 0 },
    errorMessage: { type: String, default: null, maxlength: 400 },
    monthKey: { type: String, required: true, maxlength: 7, index: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'ai_usage_logs',
  },
);

aiUsageLogSchema.index({ monthKey: 1, provider: 1, status: 1 });
aiUsageLogSchema.index({ monthKey: 1, userId: 1 });
aiUsageLogSchema.index({ createdAt: -1 });

export const AiUsageLogModel: Model<AiUsageLogDocument> =
  (mongoose.models.AiUsageLog as Model<AiUsageLogDocument> | undefined) ??
  mongoose.model<AiUsageLogDocument>('AiUsageLog', aiUsageLogSchema);

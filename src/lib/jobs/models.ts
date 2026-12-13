import mongoose, { Schema, type Model } from 'mongoose';

export type JobRunTrigger = 'qstash' | 'cron' | 'manual' | 'worker';
export type JobRunStatus = 'running' | 'success' | 'failed';

export interface JobRunDocument {
  _id: mongoose.Types.ObjectId;
  jobName: string;
  trigger: JobRunTrigger;
  status: JobRunStatus;
  requestId: string;
  triggeredBy: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  durationMs: number;
  summary: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const JobRunSchema = new Schema<JobRunDocument>(
  {
    jobName: { type: String, required: true, index: true },
    trigger: {
      type: String,
      enum: ['qstash', 'cron', 'manual', 'worker'],
      required: true,
      default: 'cron',
    },
    status: {
      type: String,
      enum: ['running', 'success', 'failed'],
      required: true,
      default: 'running',
      index: true,
    },
    requestId: { type: String, required: true },
    triggeredBy: { type: String, default: null },
    startedAt: { type: Date, required: true, default: () => new Date() },
    finishedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0, min: 0 },
    summary: { type: String, default: null },
    errorMessage: { type: String, default: null },
  },
  { timestamps: true },
);

JobRunSchema.index({ jobName: 1, startedAt: -1 });

export const JobRunModel: Model<JobRunDocument> =
  (mongoose.models.JobRun as Model<JobRunDocument> | undefined) ??
  mongoose.model<JobRunDocument>('JobRun', JobRunSchema);

export type BackgroundJobType = 'import' | 'export' | 'sheets_sync' | 'fx_recalc' | 'media_delete';
export type BackgroundJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface BackgroundJobDocument {
  _id: mongoose.Types.ObjectId;
  workspaceId: string;
  userId: string;
  type: BackgroundJobType;
  status: BackgroundJobStatus;
  progressPct: number;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const BackgroundJobSchema = new Schema<BackgroundJobDocument>(
  {
    workspaceId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ['import', 'export', 'sheets_sync', 'fx_recalc', 'media_delete'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'failed'],
      default: 'queued',
      index: true,
    },
    progressPct: { type: Number, default: 0, min: 0, max: 100 },
    payload: { type: Schema.Types.Mixed, default: {} },
    result: { type: Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

BackgroundJobSchema.index({ workspaceId: 1, type: 1, createdAt: -1 });

export const BackgroundJobModel: Model<BackgroundJobDocument> =
  (mongoose.models.BackgroundJob as Model<BackgroundJobDocument> | undefined) ??
  mongoose.model<BackgroundJobDocument>('BackgroundJob', BackgroundJobSchema);

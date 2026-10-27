import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  ALL_REPORT_TYPES,
  REPORT_CHART_TYPES,
  REPORT_COMPARE_MODES,
  REPORT_DATA_SOURCES,
  REPORT_DATE_PRESETS,
  REPORT_GROUP_BY_OPTIONS,
  REPORT_LIMITS,
  REPORT_METRIC_OPTIONS,
  REPORT_SCHEDULE_FREQUENCIES,
  type ReportChartType,
  type ReportCompareMode,
  type ReportDataSource,
  type ReportDatePreset,
  type ReportGroupBy,
  type ReportMetric,
  type ReportScheduleFrequency,
  type ReportType,
} from '@/constants/reports';
import type { SoftDeletableDocument } from '@/lib/base-repository';

export interface ReportFiltersRecord {
  accountIds: string[];
  categoryIds: string[];
  tags: string[];
  deductibleCategoryIds: string[];
  minAmountMinor?: number;
  maxAmountMinor?: number;
  search?: string;
}

export interface ReportConfigRecord {
  datePreset: ReportDatePreset;
  from?: string;
  to?: string;
  financialYearStart?: number;
  compare: ReportCompareMode;
  groupBy: ReportGroupBy;
  metric: ReportMetric;
  dataSource: ReportDataSource;
  chartType: ReportChartType;
  filters: ReportFiltersRecord;
}

export interface SavedReportDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  description: string;
  reportType: ReportType;
  config: ReportConfigRecord;
  isPinned: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReportScheduleDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  reportType: ReportType;
  savedReportId: string | null;
  frequency: ReportScheduleFrequency;
  dayOfWeek: number;
  dayOfMonth: number;
  recipientEmail: string;
  config: ReportConfigRecord;
  active: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date;
  lastStatus: 'pending' | 'sent' | 'failed';
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReportShareLinkDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  tokenHash: string;
  title: string;
  reportType: ReportType;
  config: ReportConfigRecord;
  expiresAt: Date;
  revokedAt: Date | null;
  viewCount: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const reportFiltersSubSchema = new Schema<ReportFiltersRecord>(
  {
    accountIds: { type: [String], default: [] },
    categoryIds: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    deductibleCategoryIds: { type: [String], default: [] },
    minAmountMinor: { type: Number, default: undefined },
    maxAmountMinor: { type: Number, default: undefined },
    search: { type: String, trim: true, maxlength: 120, default: undefined },
  },
  { _id: false },
);

const reportConfigSubSchema = new Schema<ReportConfigRecord>(
  {
    datePreset: { type: String, enum: REPORT_DATE_PRESETS, default: 'this_month' },
    from: { type: String, trim: true, default: undefined },
    to: { type: String, trim: true, default: undefined },
    financialYearStart: { type: Number, default: undefined },
    compare: { type: String, enum: REPORT_COMPARE_MODES, default: 'none' },
    groupBy: { type: String, enum: REPORT_GROUP_BY_OPTIONS, default: 'month' },
    metric: { type: String, enum: REPORT_METRIC_OPTIONS, default: 'sum' },
    dataSource: { type: String, enum: REPORT_DATA_SOURCES, default: 'expenses' },
    chartType: { type: String, enum: REPORT_CHART_TYPES, default: 'bar' },
    filters: { type: reportFiltersSubSchema, default: () => ({}) },
  },
  { _id: false },
);

const savedReportSchema = new Schema<SavedReportDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: REPORT_LIMITS.MAX_NAME_LENGTH,
    },
    description: {
      type: String,
      trim: true,
      maxlength: REPORT_LIMITS.MAX_DESCRIPTION_LENGTH,
      default: '',
    },
    reportType: {
      type: String,
      enum: ALL_REPORT_TYPES,
      default: 'custom',
    },
    config: { type: reportConfigSubSchema, required: true },
    isPinned: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'saved_reports',
  },
);

savedReportSchema.index({ userId: 1, deletedAt: 1, isPinned: -1, updatedAt: -1 });
savedReportSchema.index({ userId: 1, deletedAt: 1, reportType: 1 });

const reportScheduleSchema = new Schema<ReportScheduleDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: REPORT_LIMITS.MAX_NAME_LENGTH,
    },
    reportType: { type: String, enum: ALL_REPORT_TYPES, required: true },
    savedReportId: { type: String, default: null },
    frequency: { type: String, enum: REPORT_SCHEDULE_FREQUENCIES, required: true },
    dayOfWeek: { type: Number, min: 0, max: 6, default: 1 },
    dayOfMonth: { type: Number, min: 1, max: 28, default: 1 },
    recipientEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    config: { type: reportConfigSubSchema, required: true },
    active: { type: Boolean, default: true },
    lastRunAt: { type: Date, default: null },
    nextRunAt: { type: Date, required: true },
    lastStatus: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'report_schedules',
  },
);

reportScheduleSchema.index({ userId: 1, deletedAt: 1, active: 1, createdAt: -1 });
reportScheduleSchema.index({ active: 1, deletedAt: 1, nextRunAt: 1 });

const reportShareLinkSchema = new Schema<ReportShareLinkDocument>(
  {
    userId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: REPORT_LIMITS.MAX_NAME_LENGTH,
    },
    reportType: { type: String, enum: ALL_REPORT_TYPES, required: true },
    config: { type: reportConfigSubSchema, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    viewCount: { type: Number, default: 0, min: 0 },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'report_share_links',
  },
);

reportShareLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
reportShareLinkSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });

export const SavedReportModel: Model<SavedReportDocument> =
  (mongoose.models.SavedReport as Model<SavedReportDocument> | undefined) ??
  mongoose.model<SavedReportDocument>('SavedReport', savedReportSchema);

export const ReportScheduleModel: Model<ReportScheduleDocument> =
  (mongoose.models.ReportSchedule as Model<ReportScheduleDocument> | undefined) ??
  mongoose.model<ReportScheduleDocument>('ReportSchedule', reportScheduleSchema);

export const ReportShareLinkModel: Model<ReportShareLinkDocument> =
  (mongoose.models.ReportShareLink as Model<ReportShareLinkDocument> | undefined) ??
  mongoose.model<ReportShareLinkDocument>('ReportShareLink', reportShareLinkSchema);

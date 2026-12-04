import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  CHART_COMPARISON_MODES,
  CHART_TIME_GRAINS,
  CHART_TYPES,
  INSIGHTS_DATA_SOURCES,
  type ChartComparisonMode,
  type ChartTimeGrain,
  type InsightChartType,
  type InsightsDataSource,
} from '@/constants/insights';
import type { SoftDeletableDocument } from '@/lib/base-repository';
import type {
  CalculatedFieldInput,
  ChartDefinitionInput,
  ChartMetricInput,
  ChartOptionsInput,
  DashboardWidgetConfig,
  FilterGroup,
} from './schema';

// ---------------------------------------------------------------------------
// 1. ChartDefinition Model
// ---------------------------------------------------------------------------

export interface ChartDefinitionDocument extends SoftDeletableDocument {
  _id: Types.ObjectId | string;
  userId: string;
  name: string;
  description: string;
  source: InsightsDataSource;
  chartType: InsightChartType;
  dimensions: string[];
  metrics: ChartMetricInput[];
  groupBy: string | null;
  timeGrain: ChartTimeGrain;
  dateRange: {
    preset: string;
    from?: string;
    to?: string;
  };
  filters: FilterGroup;
  sort?: {
    field: string;
    direction: 'asc' | 'desc';
  };
  limit: number;
  comparison: ChartComparisonMode;
  calculatedFields: CalculatedFieldInput[];
  options: ChartOptionsInput;
  tags: string[];
  isFavorite: boolean;
  version: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const chartDefinitionSchema = new Schema<ChartDefinitionDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    source: { type: String, enum: INSIGHTS_DATA_SOURCES, required: true },
    chartType: { type: String, enum: CHART_TYPES, required: true },
    dimensions: { type: [String], default: [] },
    metrics: { type: Schema.Types.Mixed, required: true, default: [] },
    groupBy: { type: String, default: null },
    timeGrain: { type: String, enum: CHART_TIME_GRAINS, default: 'month' },
    dateRange: { type: Schema.Types.Mixed, default: () => ({ preset: '6m' }) },
    filters: { type: Schema.Types.Mixed, default: () => ({ logic: 'AND', conditions: [], groups: [] }) },
    sort: { type: Schema.Types.Mixed, default: undefined },
    limit: { type: Number, default: 500, min: 1, max: 5000 },
    comparison: { type: String, enum: CHART_COMPARISON_MODES, default: 'none' },
    calculatedFields: { type: Schema.Types.Mixed, default: [] },
    options: { type: Schema.Types.Mixed, default: () => ({}) },
    tags: { type: [String], default: [] },
    isFavorite: { type: Boolean, default: false },
    version: { type: Number, default: 1, min: 1 },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'custom_charts',
    timestamps: true,
  },
);

chartDefinitionSchema.index({ userId: 1, deletedAt: 1, updatedAt: -1 });
chartDefinitionSchema.index({ userId: 1, deletedAt: 1, source: 1 });
chartDefinitionSchema.index({ userId: 1, deletedAt: 1, chartType: 1 });
chartDefinitionSchema.index({ userId: 1, deletedAt: 1, isFavorite: -1, updatedAt: -1 });
chartDefinitionSchema.index({ userId: 1, deletedAt: 1, tags: 1 });

// ---------------------------------------------------------------------------
// 2. ChartVersion Model
// ---------------------------------------------------------------------------

export interface ChartVersionDocument {
  _id: Types.ObjectId | string;
  userId: string;
  chartId: string;
  version: number;
  snapshot: ChartDefinitionInput;
  createdAt: Date;
}

const chartVersionSchema = new Schema<ChartVersionDocument>(
  {
    userId: { type: String, required: true, index: true },
    chartId: { type: String, required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    snapshot: { type: Schema.Types.Mixed, required: true },
  },
  {
    collection: 'chart_versions',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

chartVersionSchema.index({ userId: 1, chartId: 1, version: -1 }, { unique: true });

// ---------------------------------------------------------------------------
// 3. DashboardLayout Model
// ---------------------------------------------------------------------------

export interface DashboardLayoutDocument extends SoftDeletableDocument {
  _id: Types.ObjectId | string;
  userId: string;
  name: string;
  description: string;
  isDefault: boolean;
  sortOrder: number;
  widgets: DashboardWidgetConfig[];
  breakpoints?: {
    mobile?: Array<{ id: string; x: number; y: number; w: number; h: number; order: number }>;
    tablet?: Array<{ id: string; x: number; y: number; w: number; h: number; order: number }>;
    desktop?: Array<{ id: string; x: number; y: number; w: number; h: number; order: number }>;
  };
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const dashboardLayoutSchema = new Schema<DashboardLayoutDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 240 },
    isDefault: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    widgets: { type: Schema.Types.Mixed, default: [] },
    breakpoints: { type: Schema.Types.Mixed, default: undefined },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'dashboard_layouts',
    timestamps: true,
  },
);

dashboardLayoutSchema.index({ userId: 1, deletedAt: 1, isDefault: -1, sortOrder: 1 });
dashboardLayoutSchema.index({ userId: 1, deletedAt: 1, 'widgets.refId': 1 });

// ---------------------------------------------------------------------------
// 4. ChartShareLink Model (Signed Expiring Read-Only Links)
// ---------------------------------------------------------------------------

export interface ChartShareLinkDocument {
  _id: Types.ObjectId | string;
  userId: string;
  chartId: string;
  tokenHash: string;
  title: string;
  expiresAt: Date;
  revokedAt: Date | null;
  viewCount: number;
  createdAt: Date;
}

const chartShareLinkSchema = new Schema<ChartShareLinkDocument>(
  {
    userId: { type: String, required: true, index: true },
    chartId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    viewCount: { type: Number, default: 0, min: 0 },
  },
  {
    collection: 'chart_share_links',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

chartShareLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// ---------------------------------------------------------------------------
// 5. InsightReport Model (Multi-Chart Composed Reports)
// ---------------------------------------------------------------------------

export interface InsightReportDocument extends SoftDeletableDocument {
  _id: Types.ObjectId | string;
  userId: string;
  name: string;
  description: string;
  blocks: Array<
    | { id: string; kind: 'chart'; chartId: string; titleOverride?: string; width: 'full' | 'half' }
    | { id: string; kind: 'text'; heading: string; body: string }
  >;
  scheduleEmail: string | null;
  scheduleFrequency: 'none' | 'weekly' | 'monthly';
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const insightReportSchema = new Schema<InsightReportDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    blocks: { type: Schema.Types.Mixed, default: [] },
    scheduleEmail: { type: String, default: null },
    scheduleFrequency: { type: String, enum: ['none', 'weekly', 'monthly'], default: 'none' },
    deletedAt: { type: Date, default: null },
  },
  {
    collection: 'insight_reports',
    timestamps: true,
  },
);

insightReportSchema.index({ userId: 1, deletedAt: 1, updatedAt: -1 });

// ---------------------------------------------------------------------------
// Exported Models (safe hot-reload guards)
// ---------------------------------------------------------------------------

export const ChartDefinitionModel: Model<ChartDefinitionDocument> =
  (mongoose.models.ChartDefinition as Model<ChartDefinitionDocument> | undefined) ??
  mongoose.model<ChartDefinitionDocument>('ChartDefinition', chartDefinitionSchema);

export const ChartVersionModel: Model<ChartVersionDocument> =
  (mongoose.models.ChartVersion as Model<ChartVersionDocument> | undefined) ??
  mongoose.model<ChartVersionDocument>('ChartVersion', chartVersionSchema);

export const DashboardLayoutModel: Model<DashboardLayoutDocument> =
  (mongoose.models.DashboardLayout as Model<DashboardLayoutDocument> | undefined) ??
  mongoose.model<DashboardLayoutDocument>('DashboardLayout', dashboardLayoutSchema);

export const ChartShareLinkModel: Model<ChartShareLinkDocument> =
  (mongoose.models.ChartShareLink as Model<ChartShareLinkDocument> | undefined) ??
  mongoose.model<ChartShareLinkDocument>('ChartShareLink', chartShareLinkSchema);

export const InsightReportModel: Model<InsightReportDocument> =
  (mongoose.models.InsightReport as Model<InsightReportDocument> | undefined) ??
  mongoose.model<InsightReportDocument>('InsightReport', insightReportSchema);

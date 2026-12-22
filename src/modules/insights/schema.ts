import { z } from 'zod';
import type { CurrencyCode } from '@/constants/currencies';
import {
  CHART_COLOR_SCHEMES,
  CHART_COMPARISON_MODES,
  CHART_DATE_PRESETS,
  CHART_METRIC_AGGREGATIONS,
  CHART_TIME_GRAINS,
  CHART_TYPE_REGISTRY,
  CHART_TYPES,
  DATA_SOURCE_REGISTRY,
  FILTER_OPERATORS,
  INSIGHTS_DATA_SOURCES,
  INSIGHTS_LIMITS,
  NUMBER_FORMATS,
  type ChartColorScheme,
  type ChartComparisonMode,
  type ChartDatePreset,
  type ChartMetricAggregation,
  type ChartNumberFormat,
  type ChartTimeGrain,
  type FilterOperator,
  type InsightChartType,
  type InsightsDataSource,
} from '@/constants/insights';

// ---------------------------------------------------------------------------
// 1. Nested Filter Tree Schema (AND / OR, bounded depth)
// ---------------------------------------------------------------------------

export const filterScalarValueSchema = z.union([
  z.string().max(160),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(160)).max(50),
]);

export const filterConditionSchema = z.object({
  field: z.string().trim().min(1).max(64),
  operator: z.enum(FILTER_OPERATORS),
  value: filterScalarValueSchema,
});

export type FilterCondition = z.infer<typeof filterConditionSchema>;

export interface FilterGroup {
  logic: 'AND' | 'OR';
  conditions: FilterCondition[];
  groups: FilterGroup[];
}

export const filterGroupSchema: z.ZodType<FilterGroup> = z.lazy(() =>
  z.object({
    logic: z.enum(['AND', 'OR']).default('AND'),
    conditions: z.array(filterConditionSchema).max(INSIGHTS_LIMITS.MAX_FILTERS).default([]),
    groups: z.array(filterGroupSchema).max(10).default([]),
  }),
);

// ---------------------------------------------------------------------------
// 2. Metrics, Calculated Fields, Date Range, Sort & Styling Options
// ---------------------------------------------------------------------------

export const chartMetricSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(
      /^[a-zA-Z_][a-zA-Z0-9_]*$/,
      'Metric identifier must use letters, digits, or underscores',
    ),
  field: z.string().trim().min(1).max(64),
  aggregation: z.enum(CHART_METRIC_AGGREGATIONS).default('sum'),
  label: z.string().trim().min(1).max(80),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code')
    .optional(),
  axis: z.enum(['left', 'right']).default('left'),
});

export type ChartMetricInput = z.infer<typeof chartMetricSchema>;

export const calculatedFieldSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, 'Calculated field ID must be a valid identifier'),
  name: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, 'Calculated field name must be a valid identifier'),
  label: z.string().trim().min(1).max(80),
  formula: z.string().trim().min(1).max(240),
  format: z.enum(NUMBER_FORMATS).default('number'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

export type CalculatedFieldInput = z.infer<typeof calculatedFieldSchema>;

export const chartDateRangeSchema = z.object({
  preset: z.enum(CHART_DATE_PRESETS).default('6m'),
  from: z.string().trim().max(32).optional(),
  to: z.string().trim().max(32).optional(),
});

export const chartSortSchema = z.object({
  field: z.string().trim().min(1).max(64).default(''),
  direction: z.enum(['asc', 'desc']).default('desc'),
});

export const chartThresholdSchema = z.object({
  label: z.string().trim().min(1).max(40),
  value: z.number().finite(),
  tone: z.enum(['gain', 'warning', 'loss']).default('warning'),
});

export const chartOptionsSchema = z.object({
  stacked: z.boolean().default(false),
  percentStacked: z.boolean().default(false),
  smooth: z.boolean().default(true),
  showLabels: z.boolean().default(false),
  showLegend: z.boolean().default(true),
  showGrid: z.boolean().default(true),
  showTotals: z.boolean().default(true),
  goalLine: z.number().finite().nullable().optional(),
  thresholds: z.array(chartThresholdSchema).max(5).default([]),
  colorScheme: z.enum(CHART_COLOR_SCHEMES).default('aurora'),
  numberFormat: z.enum(NUMBER_FORMATS).default('currency'),
  xAxisTitle: z.string().trim().max(60).optional(),
  yAxisTitle: z.string().trim().max(60).optional(),
  rightAxisTitle: z.string().trim().max(60).optional(),
});

export type ChartOptionsInput = z.infer<typeof chartOptionsSchema>;

// ---------------------------------------------------------------------------
// 3. ChartDefinition Schema with Registry & Cross-Field Refinements
// ---------------------------------------------------------------------------

function countFilterConditions(group: FilterGroup, depth = 1): { count: number; maxDepth: number } {
  let count = group.conditions.length;
  let maxDepth = depth;
  for (const child of group.groups) {
    const nested = countFilterConditions(child, depth + 1);
    count += nested.count;
    if (nested.maxDepth > maxDepth) maxDepth = nested.maxDepth;
  }
  return { count, maxDepth };
}

function collectFilterConditions(group: FilterGroup): FilterCondition[] {
  const list = [...group.conditions];
  for (const child of group.groups) {
    list.push(...collectFilterConditions(child));
  }
  return list;
}

export const chartDefinitionCoreSchema = z.object({
  name: z.string().trim().min(2, 'Chart name must be at least 2 characters').max(120),
  description: z.string().trim().max(400).default(''),
  source: z.enum(INSIGHTS_DATA_SOURCES),
  chartType: z.enum(CHART_TYPES),
  dimensions: z
    .array(z.string().trim().min(1).max(64))
    .max(INSIGHTS_LIMITS.MAX_DIMENSIONS)
    .default([]),
  metrics: z
    .array(chartMetricSchema)
    .min(1, 'Select at least one metric')
    .max(INSIGHTS_LIMITS.MAX_METRICS),
  groupBy: z.string().trim().max(64).nullable().optional(),
  timeGrain: z.enum(CHART_TIME_GRAINS).default('month'),
  dateRange: chartDateRangeSchema.default({ preset: '6m' }),
  filters: filterGroupSchema.default({ logic: 'AND', conditions: [], groups: [] }),
  sort: chartSortSchema.optional(),
  limit: z
    .number()
    .int()
    .min(1)
    .max(INSIGHTS_LIMITS.MAX_QUERY_GROUPS)
    .default(INSIGHTS_LIMITS.DEFAULT_QUERY_LIMIT),
  comparison: z.enum(CHART_COMPARISON_MODES).default('none'),
  calculatedFields: z
    .array(calculatedFieldSchema)
    .max(INSIGHTS_LIMITS.MAX_CALCULATED_FIELDS)
    .default([]),
  options: chartOptionsSchema.default({
    stacked: false,
    percentStacked: false,
    smooth: true,
    showLabels: false,
    showLegend: true,
    showGrid: true,
    showTotals: true,
    thresholds: [],
    colorScheme: 'aurora',
    numberFormat: 'currency',
  }),
  tags: z.array(z.string().trim().min(1).max(32)).max(INSIGHTS_LIMITS.MAX_TAGS).default([]),
  isFavorite: z.boolean().default(false),
});

export const chartDefinitionSchema = chartDefinitionCoreSchema.superRefine((val, ctx) => {
  const sourceCfg = DATA_SOURCE_REGISTRY[val.source];
  const chartMeta = CHART_TYPE_REGISTRY[val.chartType];

  // 1. Validate dimensions against source registry
  const allowedDimKeys = new Set(sourceCfg.dimensions.map((d) => d.key));
  val.dimensions.forEach((dim, idx) => {
    if (!allowedDimKeys.has(dim)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dimensions', idx],
        message: `Dimension "${dim}" is not available on data source "${sourceCfg.label}"`,
      });
    }
  });

  // 2. Validate groupBy against source registry
  if (val.groupBy) {
    if (!allowedDimKeys.has(val.groupBy)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['groupBy'],
        message: `Series split "${val.groupBy}" is not valid for "${sourceCfg.label}"`,
      });
    } else if (!chartMeta.supportsGroupBy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['groupBy'],
        message: `${chartMeta.label} does not support series split (groupBy)`,
      });
    }
  }

  // 3. Validate metrics & allowed aggregations
  const metricMap = new Map(sourceCfg.metrics.map((m) => [m.key, m]));
  const seenMetricIds = new Set<string>();
  val.metrics.forEach((metric, idx) => {
    if (seenMetricIds.has(metric.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metrics', idx, 'id'],
        message: `Duplicate metric identifier "${metric.id}"`,
      });
    }
    seenMetricIds.add(metric.id);

    const spec = metricMap.get(metric.field);
    if (!spec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metrics', idx, 'field'],
        message: `Metric field "${metric.field}" is not available on "${sourceCfg.label}"`,
      });
    } else if (!spec.allowedAggregations.includes(metric.aggregation)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metrics', idx, 'aggregation'],
        message: `Aggregation "${metric.aggregation}" is not allowed for metric "${spec.label}"`,
      });
    }
  });

  // 4. Validate chart-type dimension & metric cardinality rules
  const totalOutputMetrics = val.metrics.length + val.calculatedFields.length;
  if (val.dimensions.length < chartMeta.minDimensions) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dimensions'],
      message: `${chartMeta.label} requires at least ${chartMeta.minDimensions} dimension${chartMeta.minDimensions > 1 ? 's' : ''}`,
    });
  }
  if (val.dimensions.length > chartMeta.maxDimensions) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dimensions'],
      message: `${chartMeta.label} supports at most ${chartMeta.maxDimensions} dimension${chartMeta.maxDimensions > 1 ? 's' : ''}`,
    });
  }
  if (totalOutputMetrics < chartMeta.minMetrics) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['metrics'],
      message: `${chartMeta.label} requires at least ${chartMeta.minMetrics} metric${chartMeta.minMetrics > 1 ? 's' : ''}`,
    });
  }
  if (val.metrics.length > chartMeta.maxMetrics && val.calculatedFields.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['metrics'],
      message: `${chartMeta.label} supports at most ${chartMeta.maxMetrics} metric${chartMeta.maxMetrics > 1 ? 's' : ''}`,
    });
  }

  // Specific structural constraints
  if (
    (val.chartType === 'pie' || val.chartType === 'donut') &&
    (val.dimensions.length !== 1 || val.metrics.length !== 1)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['chartType'],
      message: `${chartMeta.label} requires exactly 1 dimension and 1 metric`,
    });
  }
  if (val.chartType === 'scatter' && totalOutputMetrics < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['metrics'],
      message: 'Scatter plot requires 2 numeric metrics (X and Y axes)',
    });
  }
  if (val.chartType === 'bubble' && totalOutputMetrics < 3) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['metrics'],
      message: 'Bubble chart requires 3 numeric metrics (X, Y, and bubble size)',
    });
  }
  if (
    (val.chartType === 'heatmap' ||
      val.chartType === 'pivot_table' ||
      val.chartType === 'sankey') &&
    val.dimensions.length !== 2
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dimensions'],
      message: `${chartMeta.label} requires exactly 2 dimensions`,
    });
  }
  if (val.chartType === 'calendar_heatmap' && val.dimensions[0] !== 'date') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dimensions'],
      message: 'Calendar heatmap requires the "date" dimension',
    });
  }

  // 5. Validate filters against registry & depth limits
  const stats = countFilterConditions(val.filters);
  if (stats.count > INSIGHTS_LIMITS.MAX_FILTERS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['filters'],
      message: `A chart may have at most ${INSIGHTS_LIMITS.MAX_FILTERS} filter conditions`,
    });
  }
  if (stats.maxDepth > INSIGHTS_LIMITS.MAX_FILTER_DEPTH) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['filters'],
      message: `Filter nesting cannot exceed ${INSIGHTS_LIMITS.MAX_FILTER_DEPTH} levels`,
    });
  }

  const filterMap = new Map(sourceCfg.filters.map((f) => [f.key, f]));
  for (const cond of collectFilterConditions(val.filters)) {
    const fSpec = filterMap.get(cond.field);
    if (!fSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['filters'],
        message: `Filter field "${cond.field}" is not permitted on "${sourceCfg.label}"`,
      });
    } else if (!fSpec.allowedOperators.includes(cond.operator)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['filters'],
        message: `Operator "${cond.operator}" is not allowed on filter "${fSpec.label}"`,
      });
    }
  }

  // 6. Custom date range validation
  if (val.dateRange.preset === 'custom') {
    if (!val.dateRange.from || !val.dateRange.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateRange'],
        message: 'Custom date range requires both start and end dates',
      });
    }
  }
});

export type ChartDefinitionInput = z.infer<typeof chartDefinitionSchema>;

export const createChartSchema = chartDefinitionSchema;

export const updateChartSchema = chartDefinitionCoreSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Provide at least one field to update');
export type UpdateChartInput = z.infer<typeof updateChartSchema>;

export const listChartsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  source: z.enum(INSIGHTS_DATA_SOURCES).optional(),
  chartType: z.enum(CHART_TYPES).optional(),
  tag: z.string().trim().max(32).optional(),
  favoritesOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  pinnedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  sortBy: z.enum(['updatedAt', 'createdAt', 'name']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});
export type ListChartsQuery = z.infer<typeof listChartsQuerySchema>;

export const restoreChartVersionSchema = z.object({
  version: z.number().int().min(1),
});

export const executeQuerySchema = z
  .object({
    chartId: z.string().trim().max(64).optional(),
    definition: chartDefinitionSchema.optional(),
    dateRangeOverride: z
      .object({
        preset: z.enum(CHART_DATE_PRESETS).optional(),
        from: z.string().trim().max(32).optional(),
        to: z.string().trim().max(32).optional(),
      })
      .optional(),
    comparisonOverride: z.enum(CHART_COMPARISON_MODES).optional(),
    bypassCache: z.boolean().optional(),
    drillDown: z
      .object({
        dimensionKey: z.string().trim().min(1).max(64),
        dimensionValue: z.string().trim().max(160),
        limit: z.number().int().min(1).max(100).default(50),
      })
      .optional(),
  })
  .refine((val) => Boolean(val.chartId || val.definition), {
    message: 'Provide either chartId or a chart definition to query',
  });

export type ExecuteQueryInput = z.infer<typeof executeQuerySchema>;

export const aiGenerateChartSchema = z.object({
  prompt: z.string().trim().min(5, 'Describe the chart you want (at least 5 characters)').max(500),
});

export const aiExplainChartSchema = z.object({
  chartName: z.string().trim().min(1).max(120),
  source: z.enum(INSIGHTS_DATA_SOURCES),
  chartType: z.enum(CHART_TYPES),
  currency: z.string().trim().min(3).max(6).default('INR'),
  periodLabel: z.string().trim().max(120).default('Current period'),
  summary: z.record(z.string(), z.number().finite()),
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))).max(50),
});

export const createChartShareSchema = z.object({
  expiresInDays: z.number().int().min(1).max(INSIGHTS_LIMITS.MAX_SHARE_EXPIRY_DAYS).default(7),
});

export const exportChartQuerySchema = z.object({
  format: z.enum(['png', 'svg', 'pdf', 'csv', 'xlsx']).default('csv'),
  preset: z.enum(CHART_DATE_PRESETS).optional(),
  from: z.string().trim().max(32).optional(),
  to: z.string().trim().max(32).optional(),
});

// ---------------------------------------------------------------------------
// 4. Multi-Chart Composed Report Schema
// ---------------------------------------------------------------------------

export const insightReportBlockSchema = z.discriminatedUnion('kind', [
  z.object({
    id: z.string().trim().min(1).max(64),
    kind: z.literal('chart'),
    chartId: z.string().trim().min(1).max(64),
    titleOverride: z.string().trim().max(120).optional(),
    width: z.enum(['full', 'half']).default('full'),
  }),
  z.object({
    id: z.string().trim().min(1).max(64),
    kind: z.literal('text'),
    heading: z.string().trim().max(120).default(''),
    body: z.string().trim().min(1).max(2000),
  }),
]);

export const createInsightReportSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).default(''),
  blocks: z.array(insightReportBlockSchema).min(1).max(20),
  scheduleEmail: z.string().email().optional(),
  scheduleFrequency: z.enum(['none', 'weekly', 'monthly']).default('none'),
});
export type CreateInsightReportInput = z.infer<typeof createInsightReportSchema>;

// ---------------------------------------------------------------------------
// 5. DashboardLayout & Multi-Dashboard Schemas
// ---------------------------------------------------------------------------

export const dashboardWidgetSchema = z.object({
  id: z.string().trim().min(1).max(64),
  kind: z.enum(['builtin', 'custom']),
  refId: z.string().trim().min(1).max(64),
  x: z.number().int().min(0).max(11).default(0),
  y: z.number().int().min(0).max(200).default(0),
  w: z.number().int().min(1).max(12).default(6),
  h: z.number().int().min(1).max(12).default(4),
  order: z.number().int().min(0).max(200).default(0),
  titleOverride: z.string().trim().max(120).nullable().optional(),
  rangeMode: z.enum(['inherit', 'fixed']).default('inherit'),
  refreshSeconds: z.number().int().min(0).max(3600).default(0),
  hidden: z.boolean().default(false),
});

export type DashboardWidgetConfig = z.infer<typeof dashboardWidgetSchema>;

export const breakpointLayoutsSchema = z.object({
  mobile: z
    .array(
      z.object({
        id: z.string(),
        x: z.number().int().min(0).max(0),
        y: z.number().int().min(0),
        w: z.literal(1),
        h: z.number().int().min(1).max(12),
        order: z.number().int().min(0),
      }),
    )
    .optional(),
  tablet: z
    .array(
      z.object({
        id: z.string(),
        x: z.number().int().min(0).max(1),
        y: z.number().int().min(0),
        w: z.number().int().min(1).max(2),
        h: z.number().int().min(1).max(12),
        order: z.number().int().min(0),
      }),
    )
    .optional(),
  desktop: z
    .array(
      z.object({
        id: z.string(),
        x: z.number().int().min(0).max(11),
        y: z.number().int().min(0),
        w: z.number().int().min(1).max(12),
        h: z.number().int().min(1).max(12),
        order: z.number().int().min(0),
      }),
    )
    .optional(),
});

export const createDashboardSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).default(''),
  isDefault: z.boolean().default(false),
  duplicateFromId: z.string().trim().max(64).optional(),
  widgets: z.array(dashboardWidgetSchema).max(INSIGHTS_LIMITS.MAX_WIDGETS_PER_DASHBOARD).optional(),
});
export type CreateDashboardInput = z.infer<typeof createDashboardSchema>;

export const updateDashboardSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(240).optional(),
  isDefault: z.boolean().optional(),
});
export type UpdateDashboardInput = z.infer<typeof updateDashboardSchema>;

export const patchDashboardLayoutSchema = z.object({
  widgets: z.array(dashboardWidgetSchema).max(INSIGHTS_LIMITS.MAX_WIDGETS_PER_DASHBOARD),
  breakpoints: breakpointLayoutsSchema.optional(),
});
export type PatchDashboardLayoutInput = z.infer<typeof patchDashboardLayoutSchema>;

export const addDashboardWidgetSchema = z.object({
  kind: z.enum(['builtin', 'custom']),
  refId: z.string().trim().min(1).max(64),
  w: z.number().int().min(3).max(12).default(6),
  h: z.number().int().min(2).max(8).default(4),
  titleOverride: z.string().trim().max(120).nullable().optional(),
  rangeMode: z.enum(['inherit', 'fixed']).default('inherit'),
  refreshSeconds: z.number().int().min(0).max(3600).default(0),
});
export type AddDashboardWidgetInput = z.infer<typeof addDashboardWidgetSchema>;

// ---------------------------------------------------------------------------
// 6. Response DTOs
// ---------------------------------------------------------------------------

export interface ChartDefinitionDTO extends ChartDefinitionInput {
  id: string;
  version: number;
  pinnedDashboardIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChartVersionDTO {
  id: string;
  chartId: string;
  version: number;
  snapshot: ChartDefinitionInput;
  createdAt: string;
}

export interface QuerySeriesMeta {
  key: string;
  label: string;
  color: string;
  axis: 'left' | 'right';
  valueType: 'money' | 'number' | 'percent' | 'count';
  format: ChartNumberFormat;
  isCalculated?: boolean;
}

export interface QueryDataRow {
  [key: string]: string | number | null;
}

export interface ChartQueryResultDTO {
  source: InsightsDataSource;
  chartType: InsightChartType;
  currency: CurrencyCode;
  period: {
    preset: ChartDatePreset;
    from: string | null;
    to: string | null;
    label: string;
  };
  comparison: {
    mode: ChartComparisonMode;
    label: string | null;
    totals: Record<string, number>;
    deltasPct: Record<string, number | null>;
  };
  dimensions: Array<{ key: string; label: string }>;
  series: QuerySeriesMeta[];
  rows: QueryDataRow[];
  totals: Record<string, number>;
  rowCount: number;
  truncated: boolean;
  cached: boolean;
  executedMs: number;
  disclaimer?: string;
}

export interface DrillDownRecordDTO {
  id: string;
  kind: 'expense' | 'income';
  date: string;
  title: string;
  category: string;
  account: string;
  amountMinor: number;
  currency: CurrencyCode;
  paymentMethod?: string;
  notes?: string;
}

export interface DrillDownResultDTO {
  source: InsightsDataSource;
  dimensionKey: string;
  dimensionValue: string;
  totalMinor: number;
  currency: CurrencyCode;
  records: DrillDownRecordDTO[];
}

export interface DashboardLayoutDTO {
  id: string;
  name: string;
  description: string;
  isDefault: boolean;
  sortOrder: number;
  widgets: DashboardWidgetConfig[];
  breakpoints?: z.infer<typeof breakpointLayoutsSchema>;
  createdAt: string;
  updatedAt: string;
}

export interface ChartShareLinkDTO {
  id: string;
  chartId: string;
  shareUrl: string;
  expiresAt: string;
  viewCount: number;
  createdAt: string;
}

export interface InsightReportDTO {
  id: string;
  name: string;
  description: string;
  blocks: z.infer<typeof insightReportBlockSchema>[];
  scheduleEmail: string | null;
  scheduleFrequency: 'none' | 'weekly' | 'monthly';
  createdAt: string;
  updatedAt: string;
}

export type {
  ChartColorScheme,
  ChartComparisonMode,
  ChartDatePreset,
  ChartMetricAggregation,
  ChartNumberFormat,
  ChartTimeGrain,
  FilterOperator,
  InsightChartType,
  InsightsDataSource,
};

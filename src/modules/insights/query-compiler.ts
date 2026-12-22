import type { PipelineStage } from 'mongoose';
import {
  CHART_COLOR_PALETTES,
  DATA_SOURCE_REGISTRY,
  INSIGHTS_LIMITS,
  type ChartDatePreset,
  type DimensionDefinition,
  type FilterFieldDefinition,
  type InsightsDataSource,
  type MetricDefinition,
} from '@/constants/insights';
import { ValidationError } from '@/lib/errors';
import { escapeRegex } from '@/lib/mongoose';
import { evaluateFormulaAst, validateFormula } from './expression-parser';
import type {
  ChartDefinitionInput,
  FilterCondition,
  FilterGroup,
  QueryDataRow,
  QuerySeriesMeta,
} from './schema';

export interface ResolvedDateWindow {
  preset: ChartDatePreset;
  from: Date | null;
  to: Date | null;
  label: string;
}

const WEEKDAY_NAMES = ['', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Resolves a preset or custom date range into UTC bounds plus an optional comparison window.
 */
export function resolveChartDateWindow(
  range: { preset: ChartDatePreset; from?: string; to?: string },
  now = new Date(),
): ResolvedDateWindow {
  const preset = range.preset === 'inheritFromDashboard' ? 'this_month' : range.preset;
  const endOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
  );

  switch (preset) {
    case 'this_month': {
      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      return { preset, from, to: endOfToday, label: 'This Month' };
    }
    case 'last_month': {
      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
      const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
      return { preset, from, to, label: 'Last Month' };
    }
    case 'last_30_days': {
      const from = new Date(endOfToday.getTime() - 29 * 86_400_000);
      from.setUTCHours(0, 0, 0, 0);
      return { preset, from, to: endOfToday, label: 'Last 30 Days' };
    }
    case '3m': {
      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1, 0, 0, 0, 0));
      return { preset, from, to: endOfToday, label: 'Last 3 Months' };
    }
    case '6m': {
      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1, 0, 0, 0, 0));
      return { preset, from, to: endOfToday, label: 'Last 6 Months' };
    }
    case 'ytd': {
      const from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0));
      return { preset, from, to: endOfToday, label: 'Year to Date' };
    }
    case 'last_12_months': {
      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1, 0, 0, 0, 0));
      return { preset, from, to: endOfToday, label: 'Last 12 Months' };
    }
    case 'this_fy': {
      const fyStartYear = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
      const from = new Date(Date.UTC(fyStartYear, 3, 1, 0, 0, 0, 0));
      return {
        preset,
        from,
        to: endOfToday,
        label: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
      };
    }
    case 'custom': {
      const from = range.from ? new Date(`${range.from.slice(0, 10)}T00:00:00.000Z`) : null;
      const to = range.to ? new Date(`${range.to.slice(0, 10)}T23:59:59.999Z`) : null;
      if (
        (from && Number.isNaN(from.getTime())) ||
        (to && Number.isNaN(to.getTime())) ||
        (from && to && from.getTime() > to.getTime())
      ) {
        throw new ValidationError('Invalid custom date range');
      }
      return {
        preset,
        from,
        to,
        label:
          from && to
            ? `${from.toISOString().slice(0, 10)} – ${to.toISOString().slice(0, 10)}`
            : 'Custom Range',
      };
    }
    case 'all_time':
    default:
      return { preset: 'all_time', from: null, to: null, label: 'All Time' };
  }
}

export function resolveComparisonDateWindow(
  current: ResolvedDateWindow,
  mode: 'none' | 'previous_period' | 'previous_year',
): ResolvedDateWindow | null {
  if (mode === 'none' || !current.from || !current.to) return null;

  if (mode === 'previous_year') {
    const from = new Date(current.from);
    const to = new Date(current.to);
    from.setUTCFullYear(from.getUTCFullYear() - 1);
    to.setUTCFullYear(to.getUTCFullYear() - 1);
    return {
      preset: current.preset,
      from,
      to,
      label: `Prev Year (${from.toISOString().slice(0, 10)} – ${to.toISOString().slice(0, 10)})`,
    };
  }

  const spanMs = Math.max(86_400_000, current.to.getTime() - current.from.getTime() + 1);
  const to = new Date(current.from.getTime() - 1);
  const from = new Date(to.getTime() - spanMs + 1);
  return {
    preset: current.preset,
    from,
    to,
    label: `Prev Period (${from.toISOString().slice(0, 10)} – ${to.toISOString().slice(0, 10)})`,
  };
}

function assertSafeValue(value: unknown): void {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    throw new ValidationError('Object filter values and raw Mongo operators are not allowed');
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item !== null && typeof item === 'object') {
        throw new ValidationError('Nested object values in filter arrays are not allowed');
      }
    }
  }
}

function compileSingleCondition(
  cond: FilterCondition,
  filterMap: ReadonlyMap<string, FilterFieldDefinition>,
): Record<string, unknown> {
  if (cond.field.startsWith('$') || cond.field.includes('.')) {
    throw new ValidationError(`Disallowed filter field "${cond.field}"`);
  }

  const spec = filterMap.get(cond.field);
  if (!spec) {
    throw new ValidationError(`Filter field "${cond.field}" is not whitelisted`);
  }
  if (!spec.allowedOperators.includes(cond.operator)) {
    throw new ValidationError(`Operator "${cond.operator}" is not allowed on "${spec.key}"`);
  }

  assertSafeValue(cond.value);

  const coerceScalar = (raw: string | number | boolean): unknown => {
    if (spec.valueType === 'date') {
      const parsed = new Date(String(raw));
      if (Number.isNaN(parsed.getTime())) {
        throw new ValidationError(`Invalid date value for filter "${spec.label}"`);
      }
      return parsed;
    }
    if (spec.valueType === 'number') {
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        throw new ValidationError(`Invalid numeric value for filter "${spec.label}"`);
      }
      return num;
    }
    if (spec.valueType === 'boolean') {
      return raw === true || raw === 'true';
    }
    return String(raw);
  };

  const path = spec.mongoPath;
  switch (cond.operator) {
    case 'eq':
      return {
        [path]: coerceScalar(Array.isArray(cond.value) ? (cond.value[0] ?? '') : cond.value),
      };
    case 'neq':
      return {
        [path]: {
          $ne: coerceScalar(Array.isArray(cond.value) ? (cond.value[0] ?? '') : cond.value),
        },
      };
    case 'in': {
      const arr = Array.isArray(cond.value) ? cond.value : [String(cond.value)];
      return { [path]: { $in: arr.map((v) => coerceScalar(v)) } };
    }
    case 'nin': {
      const arr = Array.isArray(cond.value) ? cond.value : [String(cond.value)];
      return { [path]: { $nin: arr.map((v) => coerceScalar(v)) } };
    }
    case 'gt':
      return {
        [path]: {
          $gt: coerceScalar(Array.isArray(cond.value) ? (cond.value[0] ?? 0) : cond.value),
        },
      };
    case 'gte':
      return {
        [path]: {
          $gte: coerceScalar(Array.isArray(cond.value) ? (cond.value[0] ?? 0) : cond.value),
        },
      };
    case 'lt':
      return {
        [path]: {
          $lt: coerceScalar(Array.isArray(cond.value) ? (cond.value[0] ?? 0) : cond.value),
        },
      };
    case 'lte':
      return {
        [path]: {
          $lte: coerceScalar(Array.isArray(cond.value) ? (cond.value[0] ?? 0) : cond.value),
        },
      };
    case 'contains':
      return { [path]: { $regex: escapeRegex(String(cond.value)), $options: 'i' } };
    case 'starts_with':
      return { [path]: { $regex: `^${escapeRegex(String(cond.value))}`, $options: 'i' } };
    case 'exists':
      return { [path]: { $exists: Boolean(cond.value) } };
  }
}

/**
 * Compiles a nested AND/OR FilterGroup strictly against the source's whitelisted filter map.
 */
export function compileFilterGroup(
  group: FilterGroup,
  source: InsightsDataSource,
  depth = 1,
): Record<string, unknown> | null {
  if (depth > INSIGHTS_LIMITS.MAX_FILTER_DEPTH) {
    throw new ValidationError('Maximum filter nesting depth exceeded');
  }

  const sourceCfg = DATA_SOURCE_REGISTRY[source];
  const filterMap = new Map(sourceCfg.filters.map((f) => [f.key, f]));
  const clauses: Record<string, unknown>[] = [];

  for (const cond of group.conditions) {
    clauses.push(compileSingleCondition(cond, filterMap));
  }
  for (const child of group.groups) {
    const compiled = compileFilterGroup(child, source, depth + 1);
    if (compiled) clauses.push(compiled);
  }

  if (clauses.length === 0) return null;
  if (clauses.length === 1) return clauses[0];
  return group.logic === 'OR' ? { $or: clauses } : { $and: clauses };
}

function buildDimensionExpression(dim: DimensionDefinition): unknown {
  const ref = `$${dim.mongoPath}`;
  if (!dim.timePart) {
    return { $ifNull: [ref, 'Uncategorized'] };
  }

  switch (dim.timePart) {
    case 'date':
      return { $dateToString: { format: '%Y-%m-%d', date: ref, timezone: 'UTC' } };
    case 'week':
      return { $dateToString: { format: '%G-W%V', date: ref, timezone: 'UTC' } };
    case 'month':
      return { $dateToString: { format: '%Y-%m', date: ref, timezone: 'UTC' } };
    case 'quarter':
      return {
        $concat: [
          { $toString: { $year: { date: ref, timezone: 'UTC' } } },
          '-Q',
          {
            $toString: {
              $ceil: { $divide: [{ $month: { date: ref, timezone: 'UTC' } }, 3] },
            },
          },
        ],
      };
    case 'year':
      return { $dateToString: { format: '%Y', date: ref, timezone: 'UTC' } };
    case 'weekday':
      return { $dayOfWeek: { date: ref, timezone: 'UTC' } };
    case 'hour':
      return { $dateToString: { format: '%H:00', date: ref, timezone: 'UTC' } };
  }
}

function buildMetricValueExpr(metricSpec: MetricDefinition): unknown {
  switch (metricSpec.isComputedExpr) {
    case 'holding_invested':
      return { $multiply: [{ $ifNull: ['$quantity', 0] }, { $ifNull: ['$avgBuyPrice', 0] }] };
    case 'goal_remaining':
      return {
        $max: [
          0,
          { $subtract: [{ $ifNull: ['$targetMinor', 0] }, { $ifNull: ['$currentMinor', 0] }] },
        ],
      };
    case 'goal_progress_pct':
      return {
        $cond: [
          { $gt: [{ $ifNull: ['$targetMinor', 0] }, 0] },
          {
            $multiply: [{ $divide: [{ $ifNull: ['$currentMinor', 0] }, '$targetMinor'] }, 100],
          },
          0,
        ],
      };
    case 'net_cashflow':
    default:
      return { $ifNull: [`$${metricSpec.mongoPath}`, 0] };
  }
}

/**
 * Compiles a validated ChartDefinition into a strictly tenant-scoped, injection-proof
 * MongoDB aggregation pipeline with bounded row limits.
 */
export function compileAggregationPipeline(
  userId: string,
  definition: ChartDefinitionInput,
  dateWindow: ResolvedDateWindow,
): {
  pipeline: PipelineStage[];
  dimensionDefs: DimensionDefinition[];
  groupByDef: DimensionDefinition | null;
  metricSpecs: Array<{ input: ChartDefinitionInput['metrics'][number]; spec: MetricDefinition }>;
} {
  if (!userId || typeof userId !== 'string') {
    throw new ValidationError('Authenticated userId is required');
  }

  const sourceCfg = DATA_SOURCE_REGISTRY[definition.source];
  const dimMap = new Map(sourceCfg.dimensions.map((d) => [d.key, d]));
  const metricMap = new Map(sourceCfg.metrics.map((m) => [m.key, m]));

  const dimensionDefs = definition.dimensions.map((key) => {
    const found = dimMap.get(key);
    if (!found) {
      throw new ValidationError(`Dimension "${key}" is not whitelisted on "${sourceCfg.id}"`);
    }
    return found;
  });

  const groupByDef = definition.groupBy ? (dimMap.get(definition.groupBy) ?? null) : null;
  if (definition.groupBy && !groupByDef) {
    throw new ValidationError(`Series split "${definition.groupBy}" is not whitelisted`);
  }

  const metricSpecs = definition.metrics.map((m) => {
    const spec = metricMap.get(m.field);
    if (!spec) {
      throw new ValidationError(`Metric "${m.field}" is not whitelisted on "${sourceCfg.id}"`);
    }
    if (!spec.allowedAggregations.includes(m.aggregation)) {
      throw new ValidationError(`Aggregation "${m.aggregation}" is not allowed on "${m.field}"`);
    }
    return { input: m, spec };
  });

  // Base tenant + soft-delete match stage (ALWAYS first)
  const baseMatch: Record<string, unknown> = {
    userId,
    deletedAt: null,
  };

  if (sourceCfg.dateField && (dateWindow.from || dateWindow.to)) {
    const dateCond: Record<string, Date> = {};
    if (dateWindow.from) dateCond.$gte = dateWindow.from;
    if (dateWindow.to) dateCond.$lte = dateWindow.to;
    baseMatch[sourceCfg.dateField] = dateCond;
  }

  const pipeline: PipelineStage[] = [];

  // Special handling for unified_transactions: union incomes + expenses, both strictly tenant-scoped
  if (definition.source === 'transactions') {
    const incomeDateMatch: Record<string, unknown> = { userId, deletedAt: null };
    const expenseDateMatch: Record<string, unknown> = { userId, deletedAt: null };
    if (dateWindow.from || dateWindow.to) {
      const dateCond: Record<string, Date> = {};
      if (dateWindow.from) dateCond.$gte = dateWindow.from;
      if (dateWindow.to) dateCond.$lte = dateWindow.to;
      incomeDateMatch.date = dateCond;
      expenseDateMatch.date = dateCond;
    }

    pipeline.push(
      { $match: incomeDateMatch },
      {
        $project: {
          userId: 1,
          deletedAt: 1,
          date: 1,
          categoryId: 1,
          accountId: 1,
          merchant: '$title',
          paymentMethod: { $literal: 'income' },
          flowType: { $literal: 'Income' },
          sourceLabel: '$title',
          amount: '$amount',
          incomeAmount: '$amount',
          expenseAmount: { $literal: 0 },
          signedAmount: '$amount',
        },
      },
      {
        $unionWith: {
          coll: 'expenses',
          pipeline: [
            { $match: expenseDateMatch },
            {
              $project: {
                userId: 1,
                deletedAt: 1,
                date: 1,
                categoryId: 1,
                accountId: 1,
                merchant: 1,
                paymentMethod: 1,
                flowType: { $literal: 'Expense' },
                sourceLabel: '$merchant',
                amount: '$amount',
                incomeAmount: { $literal: 0 },
                expenseAmount: '$amount',
                signedAmount: { $multiply: ['$amount', -1] },
              },
            },
          ],
        },
      },
    );
  } else {
    pipeline.push({ $match: baseMatch });
  }

  const filterMatch = compileFilterGroup(definition.filters, definition.source);
  if (filterMatch) {
    pipeline.push({ $match: filterMatch });
  }

  // Unwind array dimensions (e.g. tags) safely
  const unwindDims = [...dimensionDefs, ...(groupByDef ? [groupByDef] : [])].filter(
    (d) => d.isArray,
  );
  for (const arrDim of unwindDims) {
    pipeline.push({
      $unwind: {
        path: `$${arrDim.mongoPath}`,
        preserveNullAndEmptyArrays: false,
      },
    });
  }

  // Build $group _id object
  const groupId: Record<string, unknown> = {};
  for (const dim of dimensionDefs) {
    groupId[dim.key] = buildDimensionExpression(dim);
  }
  if (groupByDef) {
    groupId.__series = buildDimensionExpression(groupByDef);
  }

  const groupStage: Record<string, unknown> = {
    _id: Object.keys(groupId).length > 0 ? groupId : '__all',
  };

  for (const { input, spec } of metricSpecs) {
    const expr = buildMetricValueExpr(spec);
    switch (input.aggregation) {
      case 'sum':
      case 'percent_of_total':
      case 'running_total':
      case 'growth_pct':
        groupStage[input.id] = spec.valueType === 'count' ? { $sum: 1 } : { $sum: expr };
        break;
      case 'count':
        groupStage[input.id] = { $sum: 1 };
        break;
      case 'avg':
        groupStage[input.id] = { $avg: expr };
        break;
      case 'min':
        groupStage[input.id] = { $min: expr };
        break;
      case 'max':
        groupStage[input.id] = { $max: expr };
        break;
      case 'median':
        groupStage[input.id] = { $push: expr };
        break;
      case 'distinct_count':
        groupStage[input.id] = { $addToSet: `$${spec.mongoPath}` };
        break;
    }
  }

  pipeline.push({ $group: groupStage } as never);

  // Deterministic sort stage (whitelisted to dimension keys or metric IDs only)
  const sortField = definition.sort?.field;
  const sortDir: 1 | -1 = definition.sort?.direction === 'asc' ? 1 : -1;
  const dimKeys = new Set(dimensionDefs.map((d) => d.key));
  const metricIds = new Set(metricSpecs.map((m) => m.input.id));

  if (sortField && dimKeys.has(sortField)) {
    pipeline.push({ $sort: { [`_id.${sortField}`]: sortDir } });
  } else if (sortField && metricIds.has(sortField)) {
    pipeline.push({ $sort: { [sortField]: sortDir } });
  } else if (dimensionDefs[0]?.timePart) {
    pipeline.push({ $sort: { [`_id.${dimensionDefs[0].key}`]: 1 } });
  } else if (metricSpecs[0]) {
    pipeline.push({ $sort: { [metricSpecs[0].input.id]: -1 } });
  }

  const safeLimit = Math.min(
    INSIGHTS_LIMITS.MAX_QUERY_GROUPS,
    Math.max(1, Math.trunc(definition.limit || INSIGHTS_LIMITS.DEFAULT_QUERY_LIMIT)),
  );
  pipeline.push({ $limit: safeLimit + 1 });

  return { pipeline, dimensionDefs, groupByDef, metricSpecs };
}

function computeMedian(values: unknown): number {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const nums = values
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
  if (nums.length === 0) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
}

function toSafeIdString(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  if (raw instanceof Date) return raw.toISOString();
  if (
    typeof raw === 'object' &&
    'toHexString' in raw &&
    typeof (raw as { toHexString?: unknown }).toHexString === 'function'
  ) {
    return (raw as { toHexString: () => string }).toHexString();
  }
  return '';
}

function formatDimensionRawValue(dim: DimensionDefinition, raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return 'Uncategorized';
  if (dim.timePart === 'weekday') {
    const idx = Number(raw);
    return WEEKDAY_NAMES[idx] ?? toSafeIdString(raw);
  }
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
  return toSafeIdString(raw);
}

/**
 * Post-processes raw MongoDB $group output: resolves lookup labels, computes median/distinct,
 * applies window aggregations (percent_of_total, running_total, growth_pct), evaluates
 * user calculated fields via the safe expression parser, and pivots series if groupBy is set.
 */
export function postProcessAggregatedRows(params: {
  rawDocs: Record<string, unknown>[];
  definition: ChartDefinitionInput;
  dimensionDefs: DimensionDefinition[];
  groupByDef: DimensionDefinition | null;
  metricSpecs: Array<{ input: ChartDefinitionInput['metrics'][number]; spec: MetricDefinition }>;
  lookupMaps: {
    category: ReadonlyMap<string, string>;
    account: ReadonlyMap<string, string>;
    group: ReadonlyMap<string, string>;
    holding: ReadonlyMap<string, string>;
  };
}): {
  rows: QueryDataRow[];
  series: QuerySeriesMeta[];
  totals: Record<string, number>;
  truncated: boolean;
} {
  const { rawDocs, definition, dimensionDefs, groupByDef, metricSpecs, lookupMaps } = params;
  const maxLimit = Math.min(
    INSIGHTS_LIMITS.MAX_QUERY_GROUPS,
    Math.max(1, Math.trunc(definition.limit || INSIGHTS_LIMITS.DEFAULT_QUERY_LIMIT)),
  );
  const truncated = rawDocs.length > maxLimit;
  const sliced = truncated ? rawDocs.slice(0, maxLimit) : rawDocs;

  const resolveLabel = (dim: DimensionDefinition, rawVal: unknown): string => {
    const str = formatDimensionRawValue(dim, rawVal);
    if (!dim.lookup) return str;
    return lookupMaps[dim.lookup].get(str) ?? (str === 'Uncategorized' ? 'Uncategorized' : str);
  };

  // Step 1: Normalize rows & resolve median/distinct_count
  let rows: QueryDataRow[] = sliced.map((doc) => {
    const idObj =
      doc._id && typeof doc._id === 'object' ? (doc._id as Record<string, unknown>) : {};
    const row: QueryDataRow = {};

    for (const dim of dimensionDefs) {
      const rawVal = idObj[dim.key];
      row[dim.key] = resolveLabel(dim, rawVal);
      row[`__raw_${dim.key}`] = toSafeIdString(rawVal);
    }

    if (groupByDef) {
      row.__series = resolveLabel(groupByDef, idObj.__series);
    }

    for (const { input } of metricSpecs) {
      const rawMetric = doc[input.id];
      if (input.aggregation === 'median') {
        row[input.id] = Math.round(computeMedian(rawMetric) * 100) / 100;
      } else if (input.aggregation === 'distinct_count') {
        row[input.id] = Array.isArray(rawMetric)
          ? rawMetric.filter((v) => v !== null && v !== undefined).length
          : 0;
      } else {
        const num = Number(rawMetric ?? 0);
        row[input.id] = Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
      }
    }

    return row;
  });

  // Step 2: Apply window aggregations (percent_of_total, running_total, growth_pct)
  for (const { input } of metricSpecs) {
    if (input.aggregation === 'percent_of_total') {
      const grandTotal = rows.reduce((sum, r) => sum + Number(r[input.id] ?? 0), 0);
      rows = rows.map((r) => ({
        ...r,
        [input.id]:
          grandTotal > 0 ? Math.round((Number(r[input.id] ?? 0) / grandTotal) * 10000) / 100 : 0,
      }));
    } else if (input.aggregation === 'running_total') {
      let cumulative = 0;
      rows = rows.map((r) => {
        cumulative += Number(r[input.id] ?? 0);
        return { ...r, [input.id]: Math.round(cumulative * 100) / 100 };
      });
    } else if (input.aggregation === 'growth_pct') {
      let prev: number | null = null;
      rows = rows.map((r) => {
        const curr = Number(r[input.id] ?? 0);
        const pct =
          prev === null || prev === 0
            ? 0
            : Math.round(((curr - prev) / Math.abs(prev)) * 10000) / 100;
        prev = curr;
        return { ...r, [input.id]: pct };
      });
    }
  }

  // Step 3: Evaluate calculated fields via safe expression parser
  const palette =
    CHART_COLOR_PALETTES[definition.options.colorScheme] ?? CHART_COLOR_PALETTES.aurora;
  const allowedIdentifiers = new Set<string>(metricSpecs.map((m) => m.input.id));
  const compiledCalcs = definition.calculatedFields.map((calc) => {
    const validated = validateFormula(calc.formula, allowedIdentifiers);
    if (!validated.valid) {
      throw new ValidationError(`Calculated field "${calc.label}": ${validated.error}`);
    }
    allowedIdentifiers.add(calc.name);
    return { calc, ast: validated.ast };
  });

  if (compiledCalcs.length > 0) {
    rows = rows.map((r) => {
      const numericContext: Record<string, number> = {};
      for (const { input } of metricSpecs) {
        numericContext[input.id] = Number(r[input.id] ?? 0);
      }
      const next: QueryDataRow = { ...r };
      for (const { calc, ast } of compiledCalcs) {
        const computed = evaluateFormulaAst(ast, numericContext);
        const rounded = Number.isFinite(computed) ? Math.round(computed * 100) / 100 : 0;
        numericContext[calc.name] = rounded;
        next[calc.name] = rounded;
      }
      return next;
    });
  }

  // Step 4: Pivot rows by groupBy (__series) if active
  let series: QuerySeriesMeta[] = [];
  if (groupByDef && dimensionDefs.length === 1 && metricSpecs.length >= 1) {
    const primaryDimKey = dimensionDefs[0].key;
    const primaryMetricId = metricSpecs[0].input.id;
    const primarySpec = metricSpecs[0].spec;
    const pivotMap = new Map<string, QueryDataRow>();
    const seriesNames = new Set<string>();

    for (const r of rows) {
      const dimVal = String(r[primaryDimKey] ?? 'Uncategorized');
      const serVal = String(r.__series ?? 'Other');
      seriesNames.add(serVal);
      const bucket = pivotMap.get(dimVal) ?? {
        [primaryDimKey]: dimVal,
        [`__raw_${primaryDimKey}`]: r[`__raw_${primaryDimKey}`] ?? '',
      };
      bucket[serVal] = Number(bucket[serVal] ?? 0) + Number(r[primaryMetricId] ?? 0);
      pivotMap.set(dimVal, bucket);
    }

    const orderedSeries = Array.from(seriesNames).slice(0, 12);
    rows = Array.from(pivotMap.values()).map((bucket) => {
      const normalized: QueryDataRow = { ...bucket };
      for (const name of orderedSeries) {
        if (normalized[name] === undefined) normalized[name] = 0;
      }
      return normalized;
    });

    series = orderedSeries.map((name, idx) => ({
      key: name,
      label: name,
      color: palette[idx % palette.length],
      axis: 'left',
      valueType: primarySpec.valueType,
      format:
        primarySpec.valueType === 'money'
          ? definition.options.numberFormat
          : primarySpec.valueType === 'percent'
            ? 'percent'
            : 'number',
    }));
  } else {
    series = [
      ...metricSpecs.map(({ input, spec }, idx) => ({
        key: input.id,
        label: input.label,
        color: input.color ?? palette[idx % palette.length],
        axis: input.axis,
        valueType:
          input.aggregation === 'percent_of_total' || input.aggregation === 'growth_pct'
            ? ('percent' as const)
            : input.aggregation === 'count' || input.aggregation === 'distinct_count'
              ? ('count' as const)
              : spec.valueType,
        format:
          input.aggregation === 'percent_of_total' || input.aggregation === 'growth_pct'
            ? ('percent' as const)
            : input.aggregation === 'count' || input.aggregation === 'distinct_count'
              ? ('integer' as const)
              : spec.valueType === 'percent'
                ? ('percent' as const)
                : definition.options.numberFormat,
      })),
      ...compiledCalcs.map(({ calc }, idx) => ({
        key: calc.name,
        label: calc.label,
        color: calc.color ?? palette[(metricSpecs.length + idx) % palette.length],
        axis: 'right' as const,
        valueType: calc.format === 'percent' ? ('percent' as const) : ('number' as const),
        format: calc.format,
        isCalculated: true,
      })),
    ];
  }

  // Step 5: Compute summary totals per series
  const totals: Record<string, number> = {};
  for (const s of series) {
    if (s.valueType === 'percent') {
      const avg =
        rows.length > 0 ? rows.reduce((sum, r) => sum + Number(r[s.key] ?? 0), 0) / rows.length : 0;
      totals[s.key] = Math.round(avg * 100) / 100;
    } else {
      const total = rows.reduce((sum, r) => sum + Number(r[s.key] ?? 0), 0);
      totals[s.key] = Math.round(total * 100) / 100;
    }
  }

  return { rows, series, totals, truncated };
}

import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { Model } from 'mongoose';
import { getAuthSecret, getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  CHART_TYPE_REGISTRY,
  DATA_SOURCE_REGISTRY,
  INSIGHTS_LIMITS,
  INSIGHTS_TEMPLATES,
  type InsightsDataSource,
} from '@/constants/insights';
import { ROUTES } from '@/constants/routes';
import { aiService } from '@/lib/ai/service';
import type { PaginatedResult } from '@/lib/base-repository';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { connectToDatabase } from '@/lib/mongoose';
import { bumpCacheVersion, cacheGet, cacheSet, getCacheVersion } from '@/lib/redis';
import { AccountModel } from '@/modules/accounts/model';
import { auditService } from '@/modules/activity/service';
import { GoalModel } from '@/modules/advisor/model';
import { UserModel } from '@/modules/auth/model';
import { BillModel } from '@/modules/bills/model';
import { CategoryModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { GroupExpenseModel, GroupModel } from '@/modules/groups/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel, PriceSnapshotModel } from '@/modules/investments/model';
import { LoanModel } from '@/modules/loans/model';
import { NetWorthSnapshotModel } from '@/modules/networth/model';
import { exportInsightChartPayload } from './exporters';
import type {
  ChartDefinitionDocument,
  ChartVersionDocument,
  InsightReportDocument,
} from './model';
import {
  compileAggregationPipeline,
  compileFilterGroup,
  postProcessAggregatedRows,
  resolveChartDateWindow,
  resolveComparisonDateWindow,
  type ResolvedDateWindow,
} from './query-compiler';
import {
  chartDefinitionRepository,
  chartShareLinkRepository,
  chartVersionRepository,
  dashboardLayoutRepository,
  insightReportRepository,
} from './repository';
import {
  chartDefinitionSchema,
  type ChartDefinitionDTO,
  type ChartDefinitionInput,
  type ChartQueryResultDTO,
  type ChartShareLinkDTO,
  type ChartVersionDTO,
  type CreateInsightReportInput,
  type DrillDownRecordDTO,
  type DrillDownResultDTO,
  type ExecuteQueryInput,
  type InsightReportDTO,
  type ListChartsQuery,
  type UpdateChartInput,
} from './schema';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function getSigningKey(): Uint8Array {
  return new TextEncoder().encode(getAuthSecret());
}

function toChartDTO(
  doc: ChartDefinitionDocument,
  pinnedDashboardIds: string[] = [],
): ChartDefinitionDTO {
  const normalized = chartDefinitionSchema.parse({
    name: doc.name,
    description: doc.description ?? '',
    source: doc.source,
    chartType: doc.chartType,
    dimensions: doc.dimensions ?? [],
    metrics: doc.metrics ?? [],
    groupBy: doc.groupBy ?? null,
    timeGrain: doc.timeGrain ?? 'month',
    dateRange: doc.dateRange ?? { preset: '6m' },
    filters: doc.filters ?? { logic: 'AND', conditions: [], groups: [] },
    sort: doc.sort,
    limit: doc.limit ?? INSIGHTS_LIMITS.DEFAULT_QUERY_LIMIT,
    comparison: doc.comparison ?? 'none',
    calculatedFields: doc.calculatedFields ?? [],
    options: doc.options ?? {},
    tags: doc.tags ?? [],
    isFavorite: Boolean(doc.isFavorite),
  });

  return {
    ...normalized,
    id: String(doc._id),
    version: doc.version ?? 1,
    pinnedDashboardIds,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

function toVersionDTO(doc: ChartVersionDocument): ChartVersionDTO {
  return {
    id: String(doc._id),
    chartId: doc.chartId,
    version: doc.version,
    snapshot: doc.snapshot,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

function toInsightReportDTO(doc: InsightReportDocument): InsightReportDTO {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description ?? '',
    blocks: doc.blocks ?? [],
    scheduleEmail: doc.scheduleEmail ?? null,
    scheduleFrequency: doc.scheduleFrequency ?? 'none',
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

function getSourceModel(source: InsightsDataSource): Model<never> {
  switch (source) {
    case 'expenses':
      return ExpenseModel as unknown as Model<never>;
    case 'income':
    case 'transactions':
      return IncomeModel as unknown as Model<never>;
    case 'accounts':
      return AccountModel as unknown as Model<never>;
    case 'budgets':
      return BudgetModel as unknown as Model<never>;
    case 'bills':
      return BillModel as unknown as Model<never>;
    case 'loans':
      return LoanModel as unknown as Model<never>;
    case 'group_expenses':
      return GroupExpenseModel as unknown as Model<never>;
    case 'investments':
      return HoldingModel as unknown as Model<never>;
    case 'net_worth':
      return NetWorthSnapshotModel as unknown as Model<never>;
    case 'goals':
      return GoalModel as unknown as Model<never>;
  }
}

async function resolveUserCurrency(userId: string): Promise<CurrencyCode> {
  await connectToDatabase();
  const user = await UserModel.findOne({ _id: userId, deletedAt: null })
    .select('currency')
    .lean<{ currency?: CurrencyCode } | null>();
  return user?.currency ?? DEFAULT_CURRENCY;
}

async function buildLookupMaps(userId: string) {
  await connectToDatabase();
  const [categories, accounts, groups, holdings] = await Promise.all([
    CategoryModel.find({ userId, deletedAt: null })
      .select('_id name')
      .lean<Array<{ _id: unknown; name: string }>>(),
    AccountModel.find({ userId, deletedAt: null })
      .select('_id name')
      .lean<Array<{ _id: unknown; name: string }>>(),
    GroupModel.find({ 'members.userId': userId, deletedAt: null })
      .select('_id name')
      .lean<Array<{ _id: unknown; name: string }>>(),
    HoldingModel.find({ userId, deletedAt: null })
      .select('_id symbol name')
      .lean<Array<{ _id: unknown; symbol: string; name: string }>>(),
  ]);

  return {
    category: new Map(categories.map((c) => [String(c._id), c.name])),
    account: new Map(accounts.map((a) => [String(a._id), a.name])),
    group: new Map(groups.map((g) => [String(g._id), g.name])),
    holding: new Map(holdings.map((h) => [String(h._id), `${h.symbol} (${h.name})`])),
  };
}

/**
 * Executes specialized enriched queries for budgets (paired with actual period spend)
 * and investments (paired with latest PriceSnapshot market values) without duplicating
 * aggregation logic or sacrificing tenant isolation.
 */
async function executeEnrichedSourceQuery(
  userId: string,
  definition: ChartDefinitionInput,
  dateWindow: ResolvedDateWindow,
  lookupMaps: Awaited<ReturnType<typeof buildLookupMaps>>,
) {
  const { dimensionDefs, groupByDef, metricSpecs } = compileAggregationPipeline(
    userId,
    definition,
    dateWindow,
  );

  if (definition.source === 'budgets') {
    const budgets = await BudgetModel.find({ userId, deletedAt: null }).lean();
    const expenseMatch: Record<string, unknown> = { userId, deletedAt: null };
    if (dateWindow.from || dateWindow.to) {
      const cond: Record<string, Date> = {};
      if (dateWindow.from) cond.$gte = dateWindow.from;
      if (dateWindow.to) cond.$lte = dateWindow.to;
      expenseMatch.date = cond;
    }
    const spentAgg = await ExpenseModel.aggregate<{ _id: string; total: number }>([
      { $match: expenseMatch },
      { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
    ]).option({ maxTimeMS: INSIGHTS_LIMITS.QUERY_TIMEOUT_MS });
    const spentByCat = new Map(spentAgg.map((row) => [String(row._id ?? ''), row.total]));
    const totalSpent = spentAgg.reduce((acc, r) => acc + r.total, 0);

    const syntheticDocs: Record<string, unknown>[] = budgets.map((b) => {
      const actual = b.categoryId ? spentByCat.get(b.categoryId) ?? 0 : totalSpent;
      const remaining = Math.max(0, b.amount - actual);
      const utilizationPct = b.amount > 0 ? Math.round((actual / b.amount) * 1000) / 10 : 0;

      const idObj: Record<string, unknown> = {};
      for (const dim of dimensionDefs) {
        idObj[dim.key] = dim.key === 'category' ? (b.categoryId ?? 'Overall Budget') : b.period;
      }
      const row: Record<string, unknown> = { _id: idObj };
      for (const { input } of metricSpecs) {
        if (input.field === 'budget_amount') row[input.id] = b.amount;
        else if (input.field === 'actual_spent') row[input.id] = actual;
        else if (input.field === 'remaining') row[input.id] = remaining;
        else if (input.field === 'utilization_pct') row[input.id] = utilizationPct;
        else row[input.id] = 1;
      }
      return row;
    });

    return postProcessAggregatedRows({
      rawDocs: syntheticDocs,
      definition,
      dimensionDefs,
      groupByDef,
      metricSpecs,
      lookupMaps,
    });
  }

  // Enriched investments: join latest price snapshots to compute live currentValue and unrealized P&L
  const holdings = await HoldingModel.find({ userId, deletedAt: null }).lean();
  const symbols = Array.from(new Set(holdings.map((h) => h.symbol)));
  const snapshots = symbols.length
    ? await PriceSnapshotModel.find({ symbol: { $in: symbols } })
        .sort({ fetchedAt: -1 })
        .lean()
    : [];
  const priceBySymbol = new Map<string, number>();
  for (const snap of snapshots) {
    if (!priceBySymbol.has(snap.symbol) && typeof snap.price === 'number') {
      priceBySymbol.set(snap.symbol, snap.price);
    }
  }

  const bucketMap = new Map<string, { idObj: Record<string, unknown>; values: Record<string, number[]> }>();
  for (const h of holdings) {
    const invested = Math.round(h.quantity * h.avgBuyPrice);
    const livePrice = priceBySymbol.get(h.symbol) ?? h.avgBuyPrice;
    const currentValue = Math.round(h.quantity * livePrice);
    const pnl = currentValue - invested;
    const pnlPct = invested > 0 ? Math.round((pnl / invested) * 10000) / 100 : 0;

    const idObj: Record<string, unknown> = {};
    for (const dim of dimensionDefs) {
      if (dim.key === 'asset_type') idObj[dim.key] = h.assetType;
      else if (dim.key === 'symbol') idObj[dim.key] = h.symbol;
      else if (dim.key === 'name') idObj[dim.key] = h.name;
      else if (dim.key === 'exchange') idObj[dim.key] = h.exchange || 'N/A';
      else if (dim.key === 'currency') idObj[dim.key] = h.currency;
      else if (dim.key === 'account') idObj[dim.key] = h.accountId ?? 'Unassigned';
    }
    const bucketKey = JSON.stringify(idObj);
    const entry = bucketMap.get(bucketKey) ?? { idObj, values: {} };

    for (const { input } of metricSpecs) {
      const arr = entry.values[input.id] ?? [];
      if (input.field === 'invested_value') arr.push(invested);
      else if (input.field === 'current_value') arr.push(currentValue);
      else if (input.field === 'pnl') arr.push(pnl);
      else if (input.field === 'pnl_pct') arr.push(pnlPct);
      else if (input.field === 'quantity') arr.push(h.quantity);
      else arr.push(1);
      entry.values[input.id] = arr;
    }
    bucketMap.set(bucketKey, entry);
  }

  const rawDocs: Record<string, unknown>[] = Array.from(bucketMap.values()).map(({ idObj, values }) => {
    const doc: Record<string, unknown> = { _id: idObj };
    for (const { input } of metricSpecs) {
      const arr = values[input.id] ?? [0];
      if (input.aggregation === 'avg') {
        doc[input.id] = arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
      } else if (input.aggregation === 'min') {
        doc[input.id] = Math.min(...arr);
      } else if (input.aggregation === 'max') {
        doc[input.id] = Math.max(...arr);
      } else if (input.aggregation === 'median') {
        doc[input.id] = arr;
      } else if (input.aggregation === 'count') {
        doc[input.id] = arr.length;
      } else {
        doc[input.id] = arr.reduce((a, b) => a + b, 0);
      }
    }
    return doc;
  });

  if (metricSpecs[0]) {
    const primaryKey = metricSpecs[0].input.id;
    const dir = definition.sort?.direction === 'asc' ? 1 : -1;
    rawDocs.sort((a, b) => (Number(a[primaryKey] ?? 0) - Number(b[primaryKey] ?? 0)) * dir);
  }

  return postProcessAggregatedRows({
    rawDocs,
    definition,
    dimensionDefs,
    groupByDef,
    metricSpecs,
    lookupMaps,
  });
}

export class InsightsService {
  /**
   * Returns metadata registry (sources, chart types, templates, limits) for dynamic UI rendering.
   */
  getMetadata() {
    return {
      sources: Object.values(DATA_SOURCE_REGISTRY),
      chartTypes: Object.values(CHART_TYPE_REGISTRY),
      templates: INSIGHTS_TEMPLATES,
      limits: INSIGHTS_LIMITS,
    };
  }

  async listCharts(userId: string, query: ListChartsQuery): Promise<PaginatedResult<ChartDefinitionDTO>> {
    const [result, dashboards] = await Promise.all([
      chartDefinitionRepository.listFiltered(userId, query),
      dashboardLayoutRepository.listAllForUser(userId),
    ]);

    const pinMap = new Map<string, string[]>();
    for (const dash of dashboards) {
      for (const widget of dash.widgets ?? []) {
        if (widget.kind === 'custom' && !widget.hidden) {
          const existing = pinMap.get(widget.refId) ?? [];
          existing.push(String(dash._id));
          pinMap.set(widget.refId, existing);
        }
      }
    }

    let items = result.items.map((doc) => toChartDTO(doc, pinMap.get(String(doc._id)) ?? []));
    if (query.pinnedOnly) {
      items = items.filter((item) => item.pinnedDashboardIds.length > 0);
    }

    return {
      items,
      pagination: result.pagination,
    };
  }

  async getChartById(userId: string, chartId: string): Promise<ChartDefinitionDTO> {
    const doc = await chartDefinitionRepository.findById(userId, chartId);
    if (!doc) {
      throw new NotFoundError('Custom chart');
    }
    const pinnedDashboardIds = await dashboardLayoutRepository.findDashboardsContainingChart(
      userId,
      chartId,
    );
    return toChartDTO(doc, pinnedDashboardIds);
  }

  async createChart(userId: string, input: ChartDefinitionInput): Promise<ChartDefinitionDTO> {
    const count = await chartDefinitionRepository.countForUser(userId);
    if (count >= INSIGHTS_LIMITS.MAX_SAVED_CHARTS) {
      throw new ConflictError(
        `You have reached the limit of ${INSIGHTS_LIMITS.MAX_SAVED_CHARTS} saved charts. Delete an unused chart to create a new one.`,
      );
    }

    const validated = chartDefinitionSchema.parse(input);
    const created = await chartDefinitionRepository.create(userId, {
      ...validated,
      groupBy: validated.groupBy ?? null,
      version: 1,
    });

    const chartId = String(created._id);
    await chartVersionRepository.createSnapshot(userId, chartId, 1, validated);
    await bumpCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, validated.source));

    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: validated.name,
      action: 'create',
      after: { name: validated.name, source: validated.source, chartType: validated.chartType },
    });

    return toChartDTO(created, []);
  }

  async updateChart(
    userId: string,
    chartId: string,
    patch: UpdateChartInput,
  ): Promise<ChartDefinitionDTO> {
    const existing = await chartDefinitionRepository.findById(userId, chartId);
    if (!existing) {
      throw new NotFoundError('Custom chart');
    }

    const merged = chartDefinitionSchema.parse({
      name: patch.name ?? existing.name,
      description: patch.description ?? existing.description ?? '',
      source: patch.source ?? existing.source,
      chartType: patch.chartType ?? existing.chartType,
      dimensions: patch.dimensions ?? existing.dimensions ?? [],
      metrics: patch.metrics ?? existing.metrics ?? [],
      groupBy: patch.groupBy !== undefined ? patch.groupBy : existing.groupBy ?? null,
      timeGrain: patch.timeGrain ?? existing.timeGrain ?? 'month',
      dateRange: patch.dateRange ?? existing.dateRange ?? { preset: '6m' },
      filters: patch.filters ?? existing.filters ?? { logic: 'AND', conditions: [], groups: [] },
      sort: patch.sort !== undefined ? patch.sort : existing.sort,
      limit: patch.limit ?? existing.limit ?? INSIGHTS_LIMITS.DEFAULT_QUERY_LIMIT,
      comparison: patch.comparison ?? existing.comparison ?? 'none',
      calculatedFields: patch.calculatedFields ?? existing.calculatedFields ?? [],
      options: patch.options ? { ...(existing.options ?? {}), ...patch.options } : existing.options ?? {},
      tags: patch.tags ?? existing.tags ?? [],
      isFavorite: patch.isFavorite !== undefined ? patch.isFavorite : Boolean(existing.isFavorite),
    });

    const nextVersion = (existing.version ?? 1) + 1;
    const updated = await chartDefinitionRepository.updateById(userId, chartId, {
      $set: {
        ...merged,
        groupBy: merged.groupBy ?? null,
        version: nextVersion,
      },
    });
    if (!updated) {
      throw new NotFoundError('Custom chart');
    }

    await chartVersionRepository.createSnapshot(userId, chartId, nextVersion, merged);
    await bumpCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, merged.source));

    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: merged.name,
      action: 'update',
      before: { name: existing.name, chartType: existing.chartType, version: existing.version },
      after: { name: merged.name, chartType: merged.chartType, version: nextVersion },
    });

    const pinnedDashboardIds = await dashboardLayoutRepository.findDashboardsContainingChart(
      userId,
      chartId,
    );
    return toChartDTO(updated, pinnedDashboardIds);
  }

  async deleteChart(userId: string, chartId: string): Promise<{ deleted: true; id: string }> {
    const existing = await chartDefinitionRepository.findById(userId, chartId);
    if (!existing) {
      throw new NotFoundError('Custom chart');
    }

    await chartDefinitionRepository.softDeleteById(userId, chartId);
    await dashboardLayoutRepository.removeCustomChartFromAllDashboards(userId, chartId);
    await bumpCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, existing.source));

    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: existing.name,
      action: 'delete',
      before: { name: existing.name, source: existing.source, chartType: existing.chartType },
    });

    return { deleted: true, id: chartId };
  }

  async restoreDeletedChart(userId: string, chartId: string): Promise<ChartDefinitionDTO> {
    const restored = await chartDefinitionRepository.restoreById(userId, chartId);
    if (!restored) {
      throw new NotFoundError('Custom chart');
    }
    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: restored.name,
      action: 'restore',
    });
    return toChartDTO(restored, []);
  }

  async duplicateChart(userId: string, chartId: string): Promise<ChartDefinitionDTO> {
    const original = await this.getChartById(userId, chartId);
    return this.createChart(userId, {
      ...original,
      name: `${original.name} (Copy)`.slice(0, 120),
      isFavorite: false,
    });
  }

  async listVersions(userId: string, chartId: string): Promise<ChartVersionDTO[]> {
    const existing = await chartDefinitionRepository.findById(userId, chartId);
    if (!existing) {
      throw new NotFoundError('Custom chart');
    }
    const docs = await chartVersionRepository.listForChart(userId, chartId);
    return docs.map(toVersionDTO);
  }

  async restoreVersion(
    userId: string,
    chartId: string,
    version: number,
  ): Promise<ChartDefinitionDTO> {
    const snapshotDoc = await chartVersionRepository.findVersion(userId, chartId, version);
    if (!snapshotDoc) {
      throw new NotFoundError(`Chart version v${version}`);
    }
    const restored = await this.updateChart(userId, chartId, snapshotDoc.snapshot);
    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: restored.name,
      action: 'restore',
      after: { restoredFromVersion: version, newVersion: restored.version },
    });
    return restored;
  }

  /**
   * Runs a validated ChartDefinition (or saved chartId) against MongoDB using the
   * whitelisted QueryCompiler with source-tagged Redis caching and optional comparison period.
   */
  async executeQuery(userId: string, input: ExecuteQueryInput): Promise<ChartQueryResultDTO> {
    const startedAt = Date.now();
    await connectToDatabase();

    let definition: ChartDefinitionInput;
    if (input.definition) {
      definition = chartDefinitionSchema.parse(input.definition);
    } else if (input.chartId) {
      const saved = await this.getChartById(userId, input.chartId);
      definition = chartDefinitionSchema.parse(saved);
    } else {
      throw new ValidationError('Provide chartId or definition');
    }

    const effectiveRange = {
      preset: input.dateRangeOverride?.preset ?? definition.dateRange.preset,
      from: input.dateRangeOverride?.from ?? definition.dateRange.from,
      to: input.dateRangeOverride?.to ?? definition.dateRange.to,
    };
    const effectiveComparison = input.comparisonOverride ?? definition.comparison;

    const [sourceVersion, globalVersion] = await Promise.all([
      getCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, definition.source)),
      getCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, 'all')),
    ]);
    const combinedVersion = sourceVersion * 10_000 + globalVersion;
    const queryHash = sha256(
      JSON.stringify({ definition, effectiveRange, effectiveComparison }),
    ).slice(0, 32);
    const cacheKey = CACHE_KEYS.INSIGHTS_QUERY_RESULT(userId, combinedVersion, queryHash);

    if (!input.bypassCache) {
      const cached = await cacheGet<ChartQueryResultDTO>(cacheKey);
      if (cached) {
        return { ...cached, cached: true, executedMs: Date.now() - startedAt };
      }
    }

    const dateWindow = resolveChartDateWindow(effectiveRange);
    const [currency, lookupMaps] = await Promise.all([
      resolveUserCurrency(userId),
      buildLookupMaps(userId),
    ]);

    const runWindow = async (win: ResolvedDateWindow) => {
      if (definition.source === 'budgets' || definition.source === 'investments') {
        return executeEnrichedSourceQuery(userId, definition, win, lookupMaps);
      }

      const { pipeline, dimensionDefs, groupByDef, metricSpecs } = compileAggregationPipeline(
        userId,
        definition,
        win,
      );
      const model = getSourceModel(definition.source);
      const rawDocs = await model
        .aggregate<Record<string, unknown>>(pipeline)
        .option({ maxTimeMS: INSIGHTS_LIMITS.QUERY_TIMEOUT_MS })
        .exec();

      return postProcessAggregatedRows({
        rawDocs,
        definition,
        dimensionDefs,
        groupByDef,
        metricSpecs,
        lookupMaps,
      });
    };

    const primary = await runWindow(dateWindow);

    // Optional period comparison
    const compareWindow = resolveComparisonDateWindow(dateWindow, effectiveComparison);
    let compareTotals: Record<string, number> = {};
    const deltasPct: Record<string, number | null> = {};

    if (compareWindow) {
      const comp = await runWindow(compareWindow);
      compareTotals = comp.totals;
      for (const s of primary.series) {
        const currVal = primary.totals[s.key] ?? 0;
        const prevVal = compareTotals[s.key] ?? 0;
        deltasPct[s.key] =
          prevVal === 0
            ? currVal === 0
              ? 0
              : null
            : Math.round(((currVal - prevVal) / Math.abs(prevVal)) * 1000) / 10;
      }
    }

    const sourceCfg = DATA_SOURCE_REGISTRY[definition.source];
    const dimLabelMap = new Map(sourceCfg.dimensions.map((d) => [d.key, d.label]));

    const result: ChartQueryResultDTO = {
      source: definition.source,
      chartType: definition.chartType,
      currency,
      period: {
        preset: dateWindow.preset,
        from: dateWindow.from ? dateWindow.from.toISOString() : null,
        to: dateWindow.to ? dateWindow.to.toISOString() : null,
        label: dateWindow.label,
      },
      comparison: {
        mode: effectiveComparison,
        label: compareWindow?.label ?? null,
        totals: compareTotals,
        deltasPct,
      },
      dimensions: definition.dimensions.map((key) => ({
        key,
        label: dimLabelMap.get(key) ?? key,
      })),
      series: primary.series,
      rows: primary.rows,
      totals: primary.totals,
      rowCount: primary.rows.length,
      truncated: primary.truncated,
      cached: false,
      executedMs: Date.now() - startedAt,
      disclaimer: sourceCfg.isInvestmentRelated ? INSIGHTS_LIMITS.INVESTMENT_DISCLAIMER : undefined,
    };

    await cacheSet(cacheKey, result, CACHE_TTL_SECONDS.INSIGHTS_QUERY_RESULT);
    return result;
  }

  /**
   * Returns underlying expense/income transactions when the user clicks a bar, slice, or point.
   */
  async executeDrillDown(
    userId: string,
    input: ExecuteQueryInput,
  ): Promise<DrillDownResultDTO> {
    if (!input.drillDown) {
      throw new ValidationError('drillDown parameters are required');
    }

    await connectToDatabase();
    const definition = input.definition
      ? chartDefinitionSchema.parse(input.definition)
      : chartDefinitionSchema.parse(await this.getChartById(userId, input.chartId!));

    const sourceCfg = DATA_SOURCE_REGISTRY[definition.source];
    if (!sourceCfg.supportsDrillDown) {
      return {
        source: definition.source,
        dimensionKey: input.drillDown.dimensionKey,
        dimensionValue: input.drillDown.dimensionValue,
        totalMinor: 0,
        currency: await resolveUserCurrency(userId),
        records: [],
      };
    }

    const dateWindow = resolveChartDateWindow({
      preset: input.dateRangeOverride?.preset ?? definition.dateRange.preset,
      from: input.dateRangeOverride?.from ?? definition.dateRange.from,
      to: input.dateRangeOverride?.to ?? definition.dateRange.to,
    });
    const [currency, lookupMaps] = await Promise.all([
      resolveUserCurrency(userId),
      buildLookupMaps(userId),
    ]);

    const match: Record<string, unknown> = { userId, deletedAt: null };
    if (dateWindow.from || dateWindow.to) {
      const cond: Record<string, Date> = {};
      if (dateWindow.from) cond.$gte = dateWindow.from;
      if (dateWindow.to) cond.$lte = dateWindow.to;
      match.date = cond;
    }

    const extraFilter = compileFilterGroup(definition.filters, definition.source);
    if (extraFilter && definition.source !== 'transactions') {
      Object.assign(match, extraFilter);
    }

    // Apply clicked dimension filter
    const { dimensionKey, dimensionValue, limit } = input.drillDown;
    const dimDef = sourceCfg.dimensions.find((d) => d.key === dimensionKey);
    if (dimDef && !dimDef.timePart && dimensionValue && dimensionValue !== 'Uncategorized') {
      if (dimDef.lookup === 'category') {
        const matchedCatId = Array.from(lookupMaps.category.entries()).find(
          ([id, name]) => id === dimensionValue || name === dimensionValue,
        )?.[0];
        if (matchedCatId) match[dimDef.mongoPath] = matchedCatId;
      } else if (dimDef.lookup === 'account') {
        const matchedAccId = Array.from(lookupMaps.account.entries()).find(
          ([id, name]) => id === dimensionValue || name === dimensionValue,
        )?.[0];
        if (matchedAccId) match[dimDef.mongoPath] = matchedAccId;
      } else {
        match[dimDef.mongoPath] = dimensionValue;
      }
    } else if (dimDef?.timePart === 'month' && /^\d{4}-\d{2}$/.test(dimensionValue)) {
      const [y, m] = dimensionValue.split('-').map(Number);
      match.date = {
        $gte: new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0)),
        $lte: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
      };
    } else if (dimDef?.timePart === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(dimensionValue)) {
      match.date = {
        $gte: new Date(`${dimensionValue}T00:00:00.000Z`),
        $lte: new Date(`${dimensionValue}T23:59:59.999Z`),
      };
    }

    const records: DrillDownRecordDTO[] = [];
    if (definition.source === 'expenses' || definition.source === 'transactions') {
      const exps = await ExpenseModel.find(match).sort({ date: -1 }).limit(limit).lean();
      for (const e of exps) {
        records.push({
          id: String(e._id),
          kind: 'expense',
          date: e.date.toISOString(),
          title: e.merchant,
          category: lookupMaps.category.get(e.categoryId) ?? 'Uncategorized',
          account: lookupMaps.account.get(e.accountId) ?? 'Account',
          amountMinor: e.amount,
          currency: e.currency,
          paymentMethod: e.paymentMethod,
          notes: e.notes,
        });
      }
    }

    if (definition.source === 'income' || definition.source === 'transactions') {
      const incs = await IncomeModel.find(match).sort({ date: -1 }).limit(limit).lean();
      for (const inc of incs) {
        records.push({
          id: String(inc._id),
          kind: 'income',
          date: inc.date.toISOString(),
          title: inc.title,
          category: lookupMaps.category.get(inc.categoryId) ?? 'Income',
          account: lookupMaps.account.get(inc.accountId) ?? 'Account',
          amountMinor: inc.amount,
          currency: inc.currency,
          notes: inc.notes,
        });
      }
    }

    records.sort((a, b) => b.date.localeCompare(a.date));
    const trimmed = records.slice(0, limit);
    const totalMinor = trimmed.reduce((sum, r) => sum + r.amountMinor, 0);

    return {
      source: definition.source,
      dimensionKey,
      dimensionValue,
      totalMinor,
      currency,
      records: trimmed,
    };
  }

  /**
   * AI Assist #1: Converts a natural language chart description into a Zod-validated
   * ChartDefinition JSON (uses aiService.generateJSON with automatic 1-retry).
   * AI never computes numbers; values come strictly from QueryCompiler.
   */
  async generateChartFromPrompt(
    userId: string,
    prompt: string,
  ): Promise<{ definition: ChartDefinitionInput; provider: string; model: string }> {
    const registrySummary = Object.values(DATA_SOURCE_REGISTRY).map((s) => ({
      source: s.id,
      dimensions: s.dimensions.map((d) => d.key),
      metrics: s.metrics.map((m) => ({ key: m.key, aggs: m.allowedAggregations })),
      filters: s.filters.map((f) => f.key),
    }));

    const chartTypesSummary = Object.values(CHART_TYPE_REGISTRY).map((c) => ({
      type: c.id,
      dims: `${c.minDimensions}-${c.maxDimensions}`,
      metrics: `${c.minMetrics}-${c.maxMetrics}`,
    }));

    const systemInstruction = `You are FinFlow Insights Studio's chart architect.
Convert the user's natural language analytics request into ONE valid JSON ChartDefinition matching the strict schema.
RULES:
1. Choose ONLY whitelisted source, dimensions, metrics, aggregations, filters, and chartType from the registry below.
2. Respect chartType cardinality (e.g., pie/donut = exactly 1 dimension & 1 metric; heatmap/sankey/pivot_table = 2 dimensions; scatter = 2 metrics; bubble = 3 metrics; combo = >=2 metrics).
3. Never invent financial numbers. Output ONLY valid JSON.
4. For date presets use one of: this_month, last_month, last_30_days, 3m, 6m, ytd, last_12_months, this_fy, all_time.
5. For comparisons use: none, previous_period, previous_year.

SOURCES REGISTRY:
${JSON.stringify(registrySummary)}

CHART TYPES:
${JSON.stringify(chartTypesSummary)}`;

    const response = await aiService.generateJSON<ChartDefinitionInput>({
      userId,
      systemInstruction,
      userPrompt: `Build a ChartDefinition JSON for: "${prompt}". Return ONLY JSON matching the schema with name, description, source, chartType, dimensions, metrics (each with id, field, aggregation, label, axis), timeGrain, dateRange, filters ({logic:"AND",conditions:[],groups:[]}), limit, comparison, calculatedFields, options, tags.`,
      schema: chartDefinitionSchema,
      temperature: 0.2,
      cacheContext: 'insights-studio-chart-gen-v1',
    });

    return {
      definition: response.data,
      provider: response.provider,
      model: response.model,
    };
  }

  /**
   * AI Assist #2: Explains aggregated chart results in plain language.
   * Receives aggregated numbers only (zero PII) and always appends the financial disclaimer
   * for investment/net_worth content.
   */
  async explainChartData(
    userId: string,
    payload: {
      chartName: string;
      source: InsightsDataSource;
      chartType: string;
      currency: string;
      periodLabel: string;
      summary: Record<string, number>;
      rows: Array<Record<string, string | number | null>>;
    },
  ): Promise<{ explanation: string; disclaimer?: string; provider: string }> {
    const sourceCfg = DATA_SOURCE_REGISTRY[payload.source];
    const isInvestment = Boolean(sourceCfg.isInvestmentRelated);

    const systemInstruction = `You are FinFlow's personal finance analyst explaining a user's custom chart.
RULES:
- Use ONLY the exact aggregated numbers supplied in the JSON payload. Never invent or extrapolate unseen values.
- Money figures in the payload are stored in integer minor units (100 minor units = 1 major unit in ${payload.currency}). Convert clearly when citing amounts.
- Output 3 concise bullet points: (1) Key headline finding, (2) Notable trend, peak, or outlier, (3) One practical next step.
${isInvestment ? `- End with: "${INSIGHTS_LIMITS.INVESTMENT_DISCLAIMER}"` : ''}`;

    const res = await aiService.generate({
      userId,
      systemInstruction,
      userPrompt: `Explain this chart:\n${JSON.stringify(payload)}`,
      temperature: 0.3,
      maxTokens: 450,
      cacheContext: `insights-explain:${payload.source}:${payload.chartType}`,
    });

    const disclaimer = isInvestment ? INSIGHTS_LIMITS.INVESTMENT_DISCLAIMER : undefined;
    const text =
      disclaimer && !res.text.includes(disclaimer) ? `${res.text.trim()}\n\n_${disclaimer}_` : res.text.trim();

    return {
      explanation: text,
      disclaimer,
      provider: res.provider,
    };
  }

  /**
   * Exports a saved chart to SVG, PDF, CSV, or Excel (.xlsx).
   */
  async exportChart(
    userId: string,
    chartId: string,
    format: 'svg' | 'pdf' | 'csv' | 'xlsx',
    dateRangeOverride?: ExecuteQueryInput['dateRangeOverride'],
  ) {
    const chart = await this.getChartById(userId, chartId);
    const result = await this.executeQuery(userId, {
      chartId,
      dateRangeOverride,
    });

    const exported = await exportInsightChartPayload({ chart, result, format });

    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: chart.name,
      action: 'export',
      after: { format, rowCount: result.rowCount },
    });

    return exported;
  }

  /**
   * Creates an expiring signed read-only share link for a saved chart.
   */
  async createShareLink(
    userId: string,
    chartId: string,
    expiresInDays = 7,
  ): Promise<ChartShareLinkDTO> {
    const chart = await this.getChartById(userId, chartId);
    const boundedDays = Math.min(INSIGHTS_LIMITS.MAX_SHARE_EXPIRY_DAYS, Math.max(1, expiresInDays));
    const expiresAt = new Date(Date.now() + boundedDays * 86_400_000);

    const token = await new SignJWT({
      sub: userId,
      chartId,
      purpose: 'insight_chart_share',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime(expiresAt)
      .sign(getSigningKey());

    const doc = await chartShareLinkRepository.create({
      userId,
      chartId,
      tokenHash: sha256(token),
      title: chart.name,
      expiresAt,
    });

    void auditService.record({
      userId,
      entity: 'custom_chart',
      entityId: chartId,
      entityLabel: chart.name,
      action: 'share',
      after: { expiresAt: expiresAt.toISOString() },
    });

    const appUrl = getEnv().APP_URL.replace(/\/$/, '');
    return {
      id: String(doc._id),
      chartId,
      shareUrl: `${appUrl}${ROUTES.INSIGHTS}/share/${token}`,
      expiresAt: expiresAt.toISOString(),
      viewCount: doc.viewCount,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  /**
   * Resolves a signed read-only share token to live chart metadata + query data.
   */
  async resolveSharedChart(token: string): Promise<{
    chart: ChartDefinitionDTO;
    result: ChartQueryResultDTO;
    expiresAt: string;
  }> {
    let payload: { sub?: string; chartId?: string; purpose?: string };
    try {
      const verified = await jwtVerify(token, getSigningKey());
      payload = verified.payload as typeof payload;
    } catch {
      throw new UnauthorizedError('This shared chart link is invalid or has expired.');
    }

    if (payload.purpose !== 'insight_chart_share' || !payload.sub || !payload.chartId) {
      throw new UnauthorizedError('Invalid share link payload.');
    }

    const linkDoc = await chartShareLinkRepository.findActiveByTokenHash(sha256(token));
    if (!linkDoc) {
      throw new UnauthorizedError('This shared chart link has expired or been revoked.');
    }

    const [chart, result] = await Promise.all([
      this.getChartById(payload.sub, payload.chartId),
      this.executeQuery(payload.sub, { chartId: payload.chartId }),
    ]);
    await chartShareLinkRepository.incrementViews(String(linkDoc._id));

    return {
      chart,
      result,
      expiresAt: linkDoc.expiresAt.toISOString(),
    };
  }

  /**
   * Multi-chart composed report CRUD (can be scheduled via existing Reports scheduler).
   */
  async listInsightReports(userId: string): Promise<InsightReportDTO[]> {
    const docs = await insightReportRepository.listAllForUser(userId);
    return docs.map(toInsightReportDTO);
  }

  async createInsightReport(
    userId: string,
    input: CreateInsightReportInput,
  ): Promise<InsightReportDTO> {
    const created = await insightReportRepository.create(userId, {
      name: input.name,
      description: input.description,
      blocks: input.blocks,
      scheduleEmail: input.scheduleEmail ?? null,
      scheduleFrequency: input.scheduleFrequency,
    });

    void auditService.record({
      userId,
      entity: 'insight_report',
      entityId: String(created._id),
      entityLabel: created.name,
      action: 'create',
      after: { blockCount: input.blocks.length, scheduleFrequency: input.scheduleFrequency },
    });

    return toInsightReportDTO(created);
  }

  async deleteInsightReport(userId: string, reportId: string): Promise<{ deleted: true }> {
    const deleted = await insightReportRepository.softDeleteById(userId, reportId);
    if (!deleted) {
      throw new NotFoundError('Multi-chart report');
    }
    void auditService.record({
      userId,
      entity: 'insight_report',
      entityId: reportId,
      entityLabel: deleted.name,
      action: 'delete',
    });
    return { deleted: true };
  }
}

export const insightsService = new InsightsService();

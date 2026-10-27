import type { PipelineStage } from 'mongoose';
import type { CurrencyCode } from '@/constants/currencies';
import {
  PREBUILT_REPORT_MAP,
  REPORT_DISCLAIMER,
  REPORT_GROUP_BY_LABELS,
  REPORT_METRIC_LABELS,
  type PrebuiltReportType,
  type ReportGroupBy,
  type ReportType,
} from '@/constants/reports';
import { escapeRegex } from '@/lib/mongoose';
import { AccountModel, TransferModel } from '@/modules/accounts/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { ExpenseModel } from '@/modules/expenses/model';
import { GroupExpenseModel, GroupModel, GroupSettlementModel } from '@/modules/groups/model';
import { IncomeModel } from '@/modules/income/model';
import {
  HoldingModel,
  InvestmentTransactionModel,
  PriceSnapshotModel,
} from '@/modules/investments/model';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';
import { netWorthService } from '@/modules/networth/server';
import {
  computeDeltaMetric,
  enumerateMonthKeys,
  formatMonthKeyLabel,
  getFinancialYearStart,
  isDefaultDeductibleCategoryName,
  resolveCompareDateWindow,
  resolveReportDateWindow,
  splitDateRangeIntoChunks,
  type DateChunk,
  type ResolvedDateWindow,
} from './calculations';
import type {
  ReportConfigInput,
  ReportKpiDTO,
  ReportResultDTO,
  ReportSeriesPointDTO,
  ReportTableColumnDTO,
  ReportTableRowDTO,
  ReportTaxBreakdownDTO,
} from './schema';

interface ReferenceMaps {
  accounts: Map<string, { id: string; name: string; type: string; currentBalance: number; openingBalance: number; creditLimit: number | null }>;
  categories: Map<string, { id: string; name: string; type: string; color: string }>;
  tags: string[];
}

interface AggBucket {
  key: string;
  sumMinor: number;
  count: number;
}

interface FlowSummary {
  totalMinor: number;
  count: number;
}

function buildExpenseMatch(
  userId: string,
  from: Date,
  to: Date,
  filters: ReportConfigInput['filters'],
): Record<string, unknown> {
  const match: Record<string, unknown> = {
    userId,
    deletedAt: null,
    date: { $gte: from, $lte: to },
  };
  if (filters.accountIds.length > 0) match.accountId = { $in: filters.accountIds };
  if (filters.categoryIds.length > 0) match.categoryId = { $in: filters.categoryIds };
  if (filters.tags.length > 0) match.tags = { $in: filters.tags };
  if (filters.minAmountMinor !== undefined || filters.maxAmountMinor !== undefined) {
    const amt: Record<string, number> = {};
    if (filters.minAmountMinor !== undefined) amt.$gte = filters.minAmountMinor;
    if (filters.maxAmountMinor !== undefined) amt.$lte = filters.maxAmountMinor;
    match.amount = amt;
  }
  if (filters.search && filters.search.trim().length > 0) {
    const rx = new RegExp(escapeRegex(filters.search.trim()), 'i');
    match.$or = [{ merchant: rx }, { notes: rx }];
  }
  return match;
}

function buildIncomeMatch(
  userId: string,
  from: Date,
  to: Date,
  filters: ReportConfigInput['filters'],
): Record<string, unknown> {
  const match: Record<string, unknown> = {
    userId,
    deletedAt: null,
    status: 'received',
    date: { $gte: from, $lte: to },
  };
  if (filters.accountIds.length > 0) match.accountId = { $in: filters.accountIds };
  if (filters.categoryIds.length > 0) match.categoryId = { $in: filters.categoryIds };
  if (filters.tags.length > 0) match.tags = { $in: filters.tags };
  if (filters.minAmountMinor !== undefined || filters.maxAmountMinor !== undefined) {
    const amt: Record<string, number> = {};
    if (filters.minAmountMinor !== undefined) amt.$gte = filters.minAmountMinor;
    if (filters.maxAmountMinor !== undefined) amt.$lte = filters.maxAmountMinor;
    match.amount = amt;
  }
  if (filters.search && filters.search.trim().length > 0) {
    const rx = new RegExp(escapeRegex(filters.search.trim()), 'i');
    match.$or = [{ title: rx }, { notes: rx }];
  }
  return match;
}

function buildGroupExpression(groupBy: ReportGroupBy, isExpense: boolean): unknown {
  switch (groupBy) {
    case 'day':
      return { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } };
    case 'week':
      return { $dateToString: { format: '%G-W%V', date: '$date', timezone: 'UTC' } };
    case 'month':
      return { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } };
    case 'category':
      return '$categoryId';
    case 'account':
      return '$accountId';
    case 'tag':
      return '$tags';
    case 'merchant':
      return isExpense ? '$merchant' : '$title';
  }
}

/**
 * Executes a chunked MongoDB aggregation across Expenses or Income and merges integer buckets.
 */
async function aggregateFlowInChunks(params: {
  source: 'expenses' | 'income';
  userId: string;
  chunks: readonly DateChunk[];
  groupBy: ReportGroupBy;
  filters: ReportConfigInput['filters'];
}): Promise<Map<string, AggBucket>> {
  const merged = new Map<string, AggBucket>();
  const isExpense = params.source === 'expenses';

  for (const chunk of params.chunks) {
    const match = isExpense
      ? buildExpenseMatch(params.userId, chunk.from, chunk.to, params.filters)
      : buildIncomeMatch(params.userId, chunk.from, chunk.to, params.filters);

    const pipeline: PipelineStage[] = [{ $match: match }];

    if (params.groupBy === 'tag') {
      pipeline.push({
        $unwind: { path: '$tags', preserveNullAndEmptyArrays: false },
      });
    }

    pipeline.push({
      $group: {
        _id: buildGroupExpression(params.groupBy, isExpense),
        sumMinor: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    });

    const model = isExpense ? ExpenseModel : IncomeModel;
    const rows = await model
      .aggregate<{ _id: string | null; sumMinor: number; count: number }>(pipeline)
      .allowDiskUse(true)
      .exec();

    for (const row of rows) {
      const key = row._id && String(row._id).trim().length > 0 ? String(row._id) : 'Uncategorized';
      const existing = merged.get(key);
      if (existing) {
        existing.sumMinor += Math.trunc(row.sumMinor);
        existing.count += Math.trunc(row.count);
      } else {
        merged.set(key, {
          key,
          sumMinor: Math.trunc(row.sumMinor),
          count: Math.trunc(row.count),
        });
      }
    }
  }

  return merged;
}

async function aggregateTotalInChunks(
  source: 'expenses' | 'income',
  userId: string,
  chunks: readonly DateChunk[],
  filters: ReportConfigInput['filters'],
): Promise<FlowSummary> {
  let totalMinor = 0;
  let count = 0;
  const isExpense = source === 'expenses';
  const model = isExpense ? ExpenseModel : IncomeModel;

  for (const chunk of chunks) {
    const match = isExpense
      ? buildExpenseMatch(userId, chunk.from, chunk.to, filters)
      : buildIncomeMatch(userId, chunk.from, chunk.to, filters);

    const [row] = await model
      .aggregate<{ totalMinor: number; count: number }>([
        { $match: match },
        { $group: { _id: null, totalMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
      ])
      .allowDiskUse(true)
      .exec();

    if (row) {
      totalMinor += Math.trunc(row.totalMinor);
      count += Math.trunc(row.count);
    }
  }

  return { totalMinor, count };
}

async function loadReferenceMaps(userId: string): Promise<ReferenceMaps> {
  const [accountDocs, categoryDocs, tagDocs] = await Promise.all([
    AccountModel.find({ userId, deletedAt: null })
      .select('_id name type currentBalance openingBalance creditLimit')
      .lean()
      .exec(),
    CategoryModel.find({ userId, deletedAt: null })
      .select('_id name type color')
      .lean()
      .exec(),
    TagModel.find({ userId, deletedAt: null }).select('name').sort({ name: 1 }).limit(100).lean().exec(),
  ]);

  const accounts = new Map<
    string,
    { id: string; name: string; type: string; currentBalance: number; openingBalance: number; creditLimit: number | null }
  >();
  for (const acc of accountDocs) {
    const id = String(acc._id);
    accounts.set(id, {
      id,
      name: acc.name,
      type: acc.type,
      currentBalance: Math.trunc(acc.currentBalance),
      openingBalance: Math.trunc(acc.openingBalance),
      creditLimit: acc.creditLimit !== null ? Math.trunc(acc.creditLimit) : null,
    });
  }

  const categories = new Map<string, { id: string; name: string; type: string; color: string }>();
  for (const cat of categoryDocs) {
    const id = String(cat._id);
    categories.set(id, { id, name: cat.name, type: cat.type, color: cat.color });
  }

  return {
    accounts,
    categories,
    tags: tagDocs.map((t) => t.name),
  };
}

function resolveBucketLabel(key: string, groupBy: ReportGroupBy, refs: ReferenceMaps): string {
  if (groupBy === 'category') {
    return refs.categories.get(key)?.name ?? key;
  }
  if (groupBy === 'account') {
    return refs.accounts.get(key)?.name ?? key;
  }
  if (groupBy === 'month') {
    return formatMonthKeyLabel(key);
  }
  return key;
}

function buildFilterOptions(refs: ReferenceMaps): ReportResultDTO['filterOptions'] {
  return {
    accounts: Array.from(refs.accounts.values()).map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
    })),
    categories: Array.from(refs.categories.values()).map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
    })),
    tags: refs.tags,
  };
}

function makeDeltaKpi(
  id: string,
  label: string,
  currentMinor: number,
  previousMinor: number | null,
  tone: ReportKpiDTO['tone'] = 'neutral',
  helperText?: string,
): ReportKpiDTO {
  const delta = previousMinor !== null ? computeDeltaMetric(currentMinor, previousMinor) : null;
  return {
    id,
    label,
    valueMinor: Math.trunc(currentMinor),
    unit: 'money',
    tone,
    previousValueMinor: previousMinor !== null ? Math.trunc(previousMinor) : null,
    deltaMinor: delta?.deltaMinor ?? null,
    deltaPercent: delta?.deltaPercent ?? null,
    helperText,
  };
}

/**
 * Runs the appropriate MongoDB aggregation pipeline(s) for any prebuilt or custom report.
 */
export async function executeReportAggregation(params: {
  userId: string;
  currency: CurrencyCode;
  reportType: ReportType;
  config: ReportConfigInput;
  customTitle?: string;
}): Promise<ReportResultDTO> {
  const { userId, currency, reportType, config } = params;
  const now = new Date();

  const defaultPreset =
    reportType !== 'custom'
      ? PREBUILT_REPORT_MAP[reportType as PrebuiltReportType].defaultPreset
      : config.datePreset;

  const effectivePreset =
    reportType === 'tax_helper' && config.datePreset === 'this_month' && !config.from
      ? 'current_fy'
      : config.datePreset || defaultPreset;

  const dateWindow: ResolvedDateWindow = resolveReportDateWindow(
    {
      preset: effectivePreset,
      from: config.from,
      to: config.to,
      financialYearStart:
        reportType === 'tax_helper'
          ? (config.financialYearStart ??
            (effectivePreset === 'previous_fy'
              ? getFinancialYearStart(now) - 1
              : effectivePreset === 'current_fy'
                ? getFinancialYearStart(now)
                : undefined))
          : config.financialYearStart,
    },
    now,
  );

  const compareWindow = resolveCompareDateWindow(dateWindow, config.compare);
  const chunks = splitDateRangeIntoChunks(dateWindow.from, dateWindow.to);
  const compareChunks = compareWindow
    ? splitDateRangeIntoChunks(compareWindow.from, compareWindow.to)
    : [];

  const refs = await loadReferenceMaps(userId);
  const filterOptions = buildFilterOptions(refs);

  const baseMeta = {
    reportType,
    currency,
    generatedAt: now.toISOString(),
    period: {
      from: dateWindow.from.toISOString(),
      to: dateWindow.to.toISOString(),
      label: dateWindow.label,
      preset: dateWindow.preset,
      chunkCount: chunks.length,
    },
    compare: {
      mode: config.compare,
      from: compareWindow ? compareWindow.from.toISOString() : null,
      to: compareWindow ? compareWindow.to.toISOString() : null,
      label: compareWindow ? compareWindow.label : null,
    },
    filterOptions,
    cached: false,
    disclaimer: REPORT_DISCLAIMER,
  };

  switch (reportType) {
    case 'monthly_summary':
    case 'annual_summary':
    case 'cash_flow': {
      const groupBy: ReportGroupBy = reportType === 'monthly_summary' ? 'day' : 'month';
      const [incMap, expMap, prevIncTotal, prevExpTotal] = await Promise.all([
        aggregateFlowInChunks({ source: 'income', userId, chunks, groupBy, filters: config.filters }),
        aggregateFlowInChunks({ source: 'expenses', userId, chunks, groupBy, filters: config.filters }),
        compareChunks.length > 0
          ? aggregateTotalInChunks('income', userId, compareChunks, config.filters)
          : Promise.resolve(null),
        compareChunks.length > 0
          ? aggregateTotalInChunks('expenses', userId, compareChunks, config.filters)
          : Promise.resolve(null),
      ]);

      const keys =
        groupBy === 'month'
          ? enumerateMonthKeys(dateWindow.from, dateWindow.to)
          : Array.from(new Set([...incMap.keys(), ...expMap.keys()])).sort();

      let totalIncome = 0;
      let totalExpenses = 0;
      let runningNet = 0;
      let totalTx = 0;

      const series: ReportSeriesPointDTO[] = keys.map((key) => {
        const inc = incMap.get(key);
        const exp = expMap.get(key);
        const incMinor = inc?.sumMinor ?? 0;
        const expMinor = exp?.sumMinor ?? 0;
        const netMinor = incMinor - expMinor;
        const count = (inc?.count ?? 0) + (exp?.count ?? 0);
        totalIncome += incMinor;
        totalExpenses += expMinor;
        totalTx += count;
        runningNet += netMinor;

        return {
          key,
          label: resolveBucketLabel(key, groupBy, refs),
          primaryMinor: incMinor,
          secondaryMinor: expMinor,
          netMinor: reportType === 'cash_flow' ? runningNet : netMinor,
          count,
          averageMinor: count > 0 ? Math.round((incMinor + expMinor) / count) : 0,
        };
      });

      const netSavings = totalIncome - totalExpenses;
      const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : 0;
      const prevNet =
        prevIncTotal && prevExpTotal ? prevIncTotal.totalMinor - prevExpTotal.totalMinor : null;
      const prevRate =
        prevIncTotal && prevExpTotal && prevIncTotal.totalMinor > 0
          ? Math.round(((prevIncTotal.totalMinor - prevExpTotal.totalMinor) / prevIncTotal.totalMinor) * 1000) / 10
          : null;

      const kpis: ReportKpiDTO[] = [
        makeDeltaKpi('income', 'Total Income', totalIncome, prevIncTotal?.totalMinor ?? null, 'positive'),
        makeDeltaKpi('expenses', 'Total Expenses', totalExpenses, prevExpTotal?.totalMinor ?? null, 'negative'),
        makeDeltaKpi(
          'net',
          reportType === 'cash_flow' ? 'Net Cash Flow' : 'Net Savings',
          netSavings,
          prevNet,
          netSavings >= 0 ? 'positive' : 'negative',
        ),
        {
          id: 'savings_rate',
          label: 'Savings Rate',
          numericValue: savingsRate,
          unit: 'percent',
          tone: savingsRate >= 20 ? 'positive' : savingsRate >= 0 ? 'neutral' : 'negative',
          previousNumericValue: prevRate,
          deltaPercent: prevRate !== null ? Math.round((savingsRate - prevRate) * 10) / 10 : null,
          helperText: `${totalTx} transactions`,
        },
      ];

      const columns: ReportTableColumnDTO[] = [
        { key: 'period', label: groupBy === 'day' ? 'Date' : 'Month', align: 'left', format: 'text' },
        { key: 'income', label: 'Income', align: 'right', format: 'money' },
        { key: 'expenses', label: 'Expenses', align: 'right', format: 'money' },
        {
          key: 'net',
          label: reportType === 'cash_flow' ? 'Cumulative Net' : 'Net Savings',
          align: 'right',
          format: 'money',
        },
        { key: 'count', label: 'Txns', align: 'right', format: 'count' },
      ];

      const rows: ReportTableRowDTO[] = series.map((pt) => ({
        period: pt.label,
        income: pt.primaryMinor,
        expenses: pt.secondaryMinor ?? 0,
        net: pt.netMinor ?? 0,
        count: pt.count,
      }));

      const def = PREBUILT_REPORT_MAP[reportType];
      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy,
        metric: 'sum',
        dataSource: 'all',
        kpis,
        series,
        seriesLabels: {
          primary: 'Income',
          secondary: 'Expenses',
          net: reportType === 'cash_flow' ? 'Cumulative Cash Flow' : 'Net Savings',
        },
        columns,
        rows,
      };
    }

    case 'category': {
      const source = config.dataSource === 'income' ? 'income' : 'expenses';
      const [currentMap, compareMap] = await Promise.all([
        aggregateFlowInChunks({ source, userId, chunks, groupBy: 'category', filters: config.filters }),
        compareChunks.length > 0
          ? aggregateFlowInChunks({
              source,
              userId,
              chunks: compareChunks,
              groupBy: 'category',
              filters: config.filters,
            })
          : Promise.resolve(new Map<string, AggBucket>()),
      ]);

      const buckets = Array.from(currentMap.values()).sort((a, b) => b.sumMinor - a.sumMinor);
      const grandTotal = buckets.reduce((sum, b) => sum + b.sumMinor, 0);
      const totalCount = buckets.reduce((sum, b) => sum + b.count, 0);
      const prevGrandTotal =
        compareChunks.length > 0
          ? Array.from(compareMap.values()).reduce((sum, b) => sum + b.sumMinor, 0)
          : null;

      const series: ReportSeriesPointDTO[] = buckets.map((bucket) => {
        const prev = compareMap.get(bucket.key)?.sumMinor ?? 0;
        const cat = refs.categories.get(bucket.key);
        return {
          key: bucket.key,
          label: cat?.name ?? bucket.key,
          primaryMinor: bucket.sumMinor,
          compareMinor: compareChunks.length > 0 ? prev : undefined,
          count: bucket.count,
          averageMinor: bucket.count > 0 ? Math.round(bucket.sumMinor / bucket.count) : 0,
          sharePercent: grandTotal > 0 ? Math.round((bucket.sumMinor / grandTotal) * 1000) / 10 : 0,
          tone: cat?.color,
        };
      });

      const topCategory = series[0];
      const def = PREBUILT_REPORT_MAP.category;

      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'category',
        metric: config.metric,
        dataSource: source,
        kpis: [
          makeDeltaKpi(
            'total',
            source === 'income' ? 'Total Income' : 'Total Spend',
            grandTotal,
            prevGrandTotal,
            source === 'income' ? 'positive' : 'negative',
          ),
          {
            id: 'categories_active',
            label: 'Active Categories',
            numericValue: series.length,
            unit: 'count',
            tone: 'neutral',
            helperText: `${totalCount} transactions`,
          },
          {
            id: 'avg_ticket',
            label: 'Average per Transaction',
            valueMinor: totalCount > 0 ? Math.round(grandTotal / totalCount) : 0,
            unit: 'money',
            tone: 'neutral',
          },
          {
            id: 'top_cat',
            label: topCategory ? `Top: ${topCategory.label}` : 'Top Category',
            valueMinor: topCategory?.primaryMinor ?? 0,
            unit: 'money',
            tone: 'accent',
            helperText: topCategory ? `${topCategory.sharePercent ?? 0}% share` : 'No data',
          },
        ],
        series,
        seriesLabels: {
          primary: source === 'income' ? 'Income' : 'Expenses',
          compare: compareWindow ? compareWindow.label : undefined,
        },
        columns: [
          { key: 'category', label: 'Category', align: 'left', format: 'text' },
          { key: 'total', label: 'Amount', align: 'right', format: 'money' },
          { key: 'share', label: 'Share', align: 'right', format: 'percent' },
          { key: 'count', label: 'Txns', align: 'right', format: 'count' },
          { key: 'average', label: 'Average', align: 'right', format: 'money' },
          ...(compareChunks.length > 0
            ? [{ key: 'previous', label: 'Previous Period', align: 'right' as const, format: 'money' as const }]
            : []),
        ],
        rows: series.map((pt) => ({
          category: pt.label,
          total: pt.primaryMinor,
          share: pt.sharePercent ?? 0,
          count: pt.count,
          average: pt.averageMinor,
          ...(compareChunks.length > 0 ? { previous: pt.compareMinor ?? 0 } : {}),
        })),
      };
    }

    case 'account': {
      const [incByAcc, expByAcc, transferRows] = await Promise.all([
        aggregateFlowInChunks({ source: 'income', userId, chunks, groupBy: 'account', filters: config.filters }),
        aggregateFlowInChunks({ source: 'expenses', userId, chunks, groupBy: 'account', filters: config.filters }),
        TransferModel.aggregate<{ _id: string; outMinor: number }>([
          {
            $match: {
              userId,
              deletedAt: null,
              occurredAt: { $gte: dateWindow.from, $lte: dateWindow.to },
            },
          },
          {
            $group: {
              _id: '$fromAccountId',
              outMinor: { $sum: { $add: ['$amountMinor', '$feeMinor'] } },
            },
          },
        ])
          .allowDiskUse(true)
          .exec(),
      ]);

      const transferOutMap = new Map(transferRows.map((r) => [String(r._id), Math.trunc(r.outMinor)]));
      const selectedAccounts = Array.from(refs.accounts.values()).filter(
        (acc) => config.filters.accountIds.length === 0 || config.filters.accountIds.includes(acc.id),
      );

      let totalBalance = 0;
      let totalInflow = 0;
      let totalOutflow = 0;

      const series: ReportSeriesPointDTO[] = selectedAccounts.map((acc) => {
        const inflow = incByAcc.get(acc.id)?.sumMinor ?? 0;
        const outflow = expByAcc.get(acc.id)?.sumMinor ?? 0;
        const count = (incByAcc.get(acc.id)?.count ?? 0) + (expByAcc.get(acc.id)?.count ?? 0);
        totalBalance += acc.currentBalance;
        totalInflow += inflow;
        totalOutflow += outflow;
        return {
          key: acc.id,
          label: acc.name,
          primaryMinor: inflow,
          secondaryMinor: outflow,
          netMinor: acc.currentBalance,
          count,
          averageMinor: count > 0 ? Math.round((inflow + outflow) / count) : 0,
        };
      });

      const def = PREBUILT_REPORT_MAP.account;
      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'account',
        metric: 'sum',
        dataSource: 'all',
        kpis: [
          {
            id: 'closing_total',
            label: 'Combined Balance',
            valueMinor: totalBalance,
            unit: 'money',
            tone: totalBalance >= 0 ? 'positive' : 'negative',
            helperText: `${selectedAccounts.length} accounts`,
          },
          { id: 'inflow', label: 'Period Inflows', valueMinor: totalInflow, unit: 'money', tone: 'positive' },
          { id: 'outflow', label: 'Period Outflows', valueMinor: totalOutflow, unit: 'money', tone: 'negative' },
          {
            id: 'net_flow',
            label: 'Net Account Movement',
            valueMinor: totalInflow - totalOutflow,
            unit: 'money',
            tone: totalInflow - totalOutflow >= 0 ? 'positive' : 'negative',
          },
        ],
        series,
        seriesLabels: {
          primary: 'Inflows',
          secondary: 'Outflows',
          net: 'Current Balance',
        },
        columns: [
          { key: 'account', label: 'Account', align: 'left', format: 'text' },
          { key: 'type', label: 'Type', align: 'left', format: 'text' },
          { key: 'inflow', label: 'Inflows', align: 'right', format: 'money' },
          { key: 'outflow', label: 'Outflows', align: 'right', format: 'money' },
          { key: 'transfersOut', label: 'Transfers Out', align: 'right', format: 'money' },
          { key: 'balance', label: 'Current Balance', align: 'right', format: 'money' },
        ],
        rows: selectedAccounts.map((acc) => ({
          account: acc.name,
          type: acc.type.replace(/_/g, ' '),
          inflow: incByAcc.get(acc.id)?.sumMinor ?? 0,
          outflow: expByAcc.get(acc.id)?.sumMinor ?? 0,
          transfersOut: transferOutMap.get(acc.id) ?? 0,
          balance: acc.currentBalance,
        })),
      };
    }

    case 'net_worth': {
      // Delegate unified net worth formula (accounts + investments + assets - liabilities - borrowed loans)
      // to NetWorthService and use stored monthly snapshots where available.
      const [nwSummary, nwHistory, incByMonth, expByMonth] = await Promise.all([
        netWorthService.getSummary(userId),
        netWorthService.getHistory(userId, { range: 'all' }),
        aggregateFlowInChunks({
          source: 'income',
          userId,
          chunks,
          groupBy: 'month',
          filters: config.filters,
        }),
        aggregateFlowInChunks({
          source: 'expenses',
          userId,
          chunks,
          groupBy: 'month',
          filters: config.filters,
        }),
      ]);

      const totalAssets = nwSummary.breakdown.totalAssetsMinor;
      const investmentsValue = nwSummary.breakdown.investmentsMinor;
      const totalLiabilities = nwSummary.breakdown.totalLiabilitiesMinor;
      const currentNetWorth = nwSummary.breakdown.netWorthMinor;

      const snapshotByMonth = new Map(nwHistory.points.map((pt) => [pt.monthKey, pt]));
      const monthKeys = enumerateMonthKeys(dateWindow.from, dateWindow.to);

      // Prefer persisted monthly snapshots; backfill older months cleanly via cash-flow walk-back
      const monthlyNetWorths = new Array<number>(monthKeys.length).fill(currentNetWorth);
      const monthlyLiabilities = new Array<number>(monthKeys.length).fill(totalLiabilities);
      let cursorNw = currentNetWorth;
      for (let i = monthKeys.length - 1; i >= 0; i -= 1) {
        const key = monthKeys[i];
        const snap = snapshotByMonth.get(key);
        if (snap) {
          monthlyNetWorths[i] = snap.netWorthMinor;
          monthlyLiabilities[i] = snap.totalLiabilitiesMinor;
          cursorNw = snap.netWorthMinor;
        } else {
          monthlyNetWorths[i] = cursorNw;
          monthlyLiabilities[i] = totalLiabilities;
        }
        const monthFlow = (incByMonth.get(key)?.sumMinor ?? 0) - (expByMonth.get(key)?.sumMinor ?? 0);
        cursorNw -= monthFlow;
      }

      const series: ReportSeriesPointDTO[] = monthKeys.map((key, idx) => {
        const netMinor = monthlyNetWorths[idx];
        return {
          key,
          label: formatMonthKeyLabel(key),
          primaryMinor: netMinor,
          secondaryMinor: monthlyLiabilities[idx],
          netMinor,
          count: (incByMonth.get(key)?.count ?? 0) + (expByMonth.get(key)?.count ?? 0),
          averageMinor: netMinor,
        };
      });

      const openingNw = series[0]?.primaryMinor ?? currentNetWorth;
      const def = PREBUILT_REPORT_MAP.net_worth;

      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'month',
        metric: 'sum',
        dataSource: 'all',
        kpis: [
          makeDeltaKpi(
            'net_worth',
            'Current Net Worth',
            currentNetWorth,
            openingNw,
            currentNetWorth >= 0 ? 'positive' : 'negative',
            'vs start of period',
          ),
          { id: 'assets', label: 'Total Assets', valueMinor: totalAssets, unit: 'money', tone: 'positive' },
          { id: 'investments', label: 'Investments', valueMinor: investmentsValue, unit: 'money', tone: 'accent' },
          { id: 'liabilities', label: 'Total Liabilities', valueMinor: totalLiabilities, unit: 'money', tone: 'negative' },
        ],
        series,
        seriesLabels: {
          primary: 'Net Worth',
          secondary: 'Liabilities',
        },
        columns: [
          { key: 'month', label: 'Month', align: 'left', format: 'text' },
          { key: 'netWorth', label: 'Net Worth', align: 'right', format: 'money' },
          { key: 'inflow', label: 'Income', align: 'right', format: 'money' },
          { key: 'outflow', label: 'Expenses', align: 'right', format: 'money' },
          { key: 'change', label: 'Net Change', align: 'right', format: 'money' },
        ],
        rows: monthKeys.map((key, idx) => {
          const inc = incByMonth.get(key)?.sumMinor ?? 0;
          const exp = expByMonth.get(key)?.sumMinor ?? 0;
          return {
            month: formatMonthKeyLabel(key),
            netWorth: monthlyNetWorths[idx],
            inflow: inc,
            outflow: exp,
            change: inc - exp,
          };
        }),
      };
    }

    case 'investment_performance': {
      const [holdings, txAgg] = await Promise.all([
        HoldingModel.find({ userId, deletedAt: null }).lean().exec(),
        InvestmentTransactionModel.aggregate<{ _id: string; totalMinor: number; count: number }>([
          {
            $match: {
              userId,
              deletedAt: null,
              date: { $gte: dateWindow.from, $lte: dateWindow.to },
            },
          },
          {
            $group: {
              _id: '$type',
              totalMinor: {
                $sum: {
                  $cond: [
                    { $in: ['$type', ['dividend', 'interest']] },
                    '$price',
                    { $multiply: ['$quantity', '$price'] },
                  ],
                },
              },
              count: { $sum: 1 },
            },
          },
        ])
          .allowDiskUse(true)
          .exec(),
      ]);

      const snapshots = holdings.length
        ? await PriceSnapshotModel.aggregate<{ _id: string; latestPrice: number }>([
            { $match: { symbol: { $in: holdings.map((h) => h.symbol) } } },
            { $sort: { fetchedAt: -1 } },
            { $group: { _id: '$symbol', latestPrice: { $first: '$price' } } },
          ]).exec()
        : [];
      const priceMap = new Map(snapshots.map((s) => [s._id, Math.trunc(s.latestPrice)]));

      const byAssetType = new Map<string, { invested: number; current: number; count: number }>();
      let totalInvested = 0;
      let totalCurrent = 0;

      const holdingRows: ReportTableRowDTO[] = holdings.map((h) => {
        const invested = Math.round(h.quantity * Math.trunc(h.avgBuyPrice));
        const currentPrice = priceMap.get(h.symbol) ?? Math.trunc(h.avgBuyPrice);
        const currentValue = Math.round(h.quantity * currentPrice);
        const pnl = currentValue - invested;
        const returnPct = invested > 0 ? Math.round((pnl / invested) * 1000) / 10 : 0;

        totalInvested += invested;
        totalCurrent += currentValue;

        const bucket = byAssetType.get(h.assetType) ?? { invested: 0, current: 0, count: 0 };
        bucket.invested += invested;
        bucket.current += currentValue;
        bucket.count += 1;
        byAssetType.set(h.assetType, bucket);

        return {
          symbol: h.symbol,
          name: h.name,
          assetType: h.assetType.replace(/_/g, ' '),
          invested,
          currentValue,
          pnl,
          returnPct,
        };
      });

      const txMap = new Map(txAgg.map((t) => [t._id, Math.trunc(t.totalMinor)]));
      const dividendsAndInterest = (txMap.get('dividend') ?? 0) + (txMap.get('interest') ?? 0);
      const totalPnl = totalCurrent - totalInvested;
      const totalReturnPct = totalInvested > 0 ? Math.round((totalPnl / totalInvested) * 1000) / 10 : 0;

      const series: ReportSeriesPointDTO[] = Array.from(byAssetType.entries()).map(([assetType, data]) => ({
        key: assetType,
        label: assetType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        primaryMinor: data.current,
        secondaryMinor: data.invested,
        netMinor: data.current - data.invested,
        count: data.count,
        averageMinor: data.count > 0 ? Math.round(data.current / data.count) : 0,
        sharePercent: totalCurrent > 0 ? Math.round((data.current / totalCurrent) * 1000) / 10 : 0,
      }));

      const def = PREBUILT_REPORT_MAP.investment_performance;
      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'category',
        metric: 'sum',
        dataSource: 'all',
        kpis: [
          { id: 'invested', label: 'Invested Capital', valueMinor: totalInvested, unit: 'money', tone: 'neutral' },
          { id: 'current', label: 'Current Value', valueMinor: totalCurrent, unit: 'money', tone: 'accent' },
          {
            id: 'pnl',
            label: 'Unrealized P&L',
            valueMinor: totalPnl,
            unit: 'money',
            tone: totalPnl >= 0 ? 'positive' : 'negative',
            deltaPercent: totalReturnPct,
          },
          {
            id: 'yield',
            label: 'Dividends & Interest',
            valueMinor: dividendsAndInterest,
            unit: 'money',
            tone: 'positive',
            helperText: 'In selected period',
          },
        ],
        series,
        seriesLabels: {
          primary: 'Current Value',
          secondary: 'Invested Cost',
          net: 'Unrealized P&L',
        },
        columns: [
          { key: 'symbol', label: 'Symbol', align: 'left', format: 'text' },
          { key: 'name', label: 'Holding', align: 'left', format: 'text' },
          { key: 'assetType', label: 'Asset Class', align: 'left', format: 'text' },
          { key: 'invested', label: 'Invested', align: 'right', format: 'money' },
          { key: 'currentValue', label: 'Current Value', align: 'right', format: 'money' },
          { key: 'pnl', label: 'P&L', align: 'right', format: 'money' },
          { key: 'returnPct', label: 'Return', align: 'right', format: 'percent' },
        ],
        rows: holdingRows,
      };
    }

    case 'loans_lending': {
      const [loans, paymentsAgg] = await Promise.all([
        LoanModel.find({ userId, deletedAt: null }).sort({ startDate: -1 }).lean().exec(),
        LoanPaymentModel.aggregate<{ _id: string; paidMinor: number; count: number }>([
          { $match: { userId, deletedAt: null } },
          { $group: { _id: '$loanId', paidMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]).exec(),
      ]);

      const paidMap = new Map(paymentsAgg.map((p) => [String(p._id), Math.trunc(p.paidMinor)]));
      let lentPrincipal = 0;
      let lentOutstanding = 0;
      let borrowedPrincipal = 0;
      let borrowedOutstanding = 0;
      let overdueTotal = 0;

      const rows: ReportTableRowDTO[] = [];
      const byCounterparty = new Map<string, { lent: number; borrowed: number; count: number }>();

      for (const loan of loans) {
        const paid = paidMap.get(String(loan._id)) ?? 0;
        const principal = Math.trunc(loan.principal);
        const outstanding = Math.max(0, principal - paid);

        if (loan.direction === 'lent') {
          lentPrincipal += principal;
          lentOutstanding += outstanding;
        } else {
          borrowedPrincipal += principal;
          borrowedOutstanding += outstanding;
        }
        if (loan.status === 'overdue') overdueTotal += outstanding;

        const person = loan.counterparty.name;
        const entry = byCounterparty.get(person) ?? { lent: 0, borrowed: 0, count: 0 };
        if (loan.direction === 'lent') entry.lent += outstanding;
        else entry.borrowed += outstanding;
        entry.count += 1;
        byCounterparty.set(person, entry);

        rows.push({
          counterparty: person,
          direction: loan.direction === 'lent' ? 'Lent (Receivable)' : 'Borrowed (Payable)',
          status: loan.status,
          principal,
          paid,
          outstanding,
          dueDate: loan.dueDate ? loan.dueDate.toISOString().slice(0, 10) : 'Open-ended',
        });
      }

      const series: ReportSeriesPointDTO[] = Array.from(byCounterparty.entries()).map(([name, data]) => ({
        key: name,
        label: name,
        primaryMinor: data.lent,
        secondaryMinor: data.borrowed,
        netMinor: data.lent - data.borrowed,
        count: data.count,
        averageMinor: data.count > 0 ? Math.round((data.lent + data.borrowed) / data.count) : 0,
      }));

      const def = PREBUILT_REPORT_MAP.loans_lending;
      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'merchant',
        metric: 'sum',
        dataSource: 'all',
        kpis: [
          {
            id: 'lent_out',
            label: 'Receivables Outstanding',
            valueMinor: lentOutstanding,
            unit: 'money',
            tone: 'positive',
            helperText: `Of ${lentPrincipal > 0 ? 'active' : '0'} lent principal`,
          },
          {
            id: 'borrowed_out',
            label: 'Payables Outstanding',
            valueMinor: borrowedOutstanding,
            unit: 'money',
            tone: 'negative',
            helperText: `${borrowedPrincipal > 0 ? 'Tracked liabilities' : 'No payables'}`,
          },
          {
            id: 'net_lending',
            label: 'Net Lending Position',
            valueMinor: lentOutstanding - borrowedOutstanding,
            unit: 'money',
            tone: lentOutstanding >= borrowedOutstanding ? 'positive' : 'negative',
          },
          {
            id: 'overdue',
            label: 'Overdue Exposure',
            valueMinor: overdueTotal,
            unit: 'money',
            tone: overdueTotal > 0 ? 'negative' : 'neutral',
          },
        ],
        series,
        seriesLabels: {
          primary: 'Lent Outstanding',
          secondary: 'Borrowed Outstanding',
          net: 'Net Position',
        },
        columns: [
          { key: 'counterparty', label: 'Counterparty', align: 'left', format: 'text' },
          { key: 'direction', label: 'Direction', align: 'left', format: 'text' },
          { key: 'status', label: 'Status', align: 'left', format: 'text' },
          { key: 'principal', label: 'Principal', align: 'right', format: 'money' },
          { key: 'paid', label: 'Repaid', align: 'right', format: 'money' },
          { key: 'outstanding', label: 'Outstanding', align: 'right', format: 'money' },
          { key: 'dueDate', label: 'Due Date', align: 'left', format: 'text' },
        ],
        rows,
      };
    }

    case 'group_settlement': {
      const groups = await GroupModel.find({
        deletedAt: null,
        $or: [{ createdBy: userId }, { 'members.userId': userId }],
      })
        .lean()
        .exec();

      const groupIds = groups.map((g) => String(g._id));
      const [groupExpenses, groupSettlements] = groupIds.length
        ? await Promise.all([
            GroupExpenseModel.find({
              groupId: { $in: groupIds },
              deletedAt: null,
              date: { $gte: dateWindow.from, $lte: dateWindow.to },
            })
              .lean()
              .exec(),
            GroupSettlementModel.find({
              groupId: { $in: groupIds },
              deletedAt: null,
              date: { $gte: dateWindow.from, $lte: dateWindow.to },
            })
              .lean()
              .exec(),
          ])
        : [[], []];

      let totalPaid = 0;
      let totalShare = 0;
      let totalSettledNet = 0;

      const series: ReportSeriesPointDTO[] = [];
      const rows: ReportTableRowDTO[] = [];

      for (const group of groups) {
        const gid = String(group._id);
        const myMember = group.members.find((m) => m.userId === userId);
        const myMemberId = myMember?.memberId ?? null;

        let paid = 0;
        let share = 0;
        let settledIn = 0;
        let settledOut = 0;
        let txCount = 0;

        for (const exp of groupExpenses) {
          if (exp.groupId !== gid) continue;
          txCount += 1;
          if (myMemberId) {
            for (const p of exp.paidBy) {
              if (p.memberId === myMemberId) paid += Math.trunc(p.amount);
            }
            for (const s of exp.splits) {
              if (s.memberId === myMemberId) share += Math.trunc(s.amount);
            }
          }
        }

        for (const set of groupSettlements) {
          if (set.groupId !== gid || !myMemberId) continue;
          if (set.to === myMemberId) settledIn += Math.trunc(set.amount);
          if (set.from === myMemberId) settledOut += Math.trunc(set.amount);
        }

        const netBalance = paid - share + settledOut - settledIn;
        totalPaid += paid;
        totalShare += share;
        totalSettledNet += settledIn + settledOut;

        series.push({
          key: gid,
          label: group.name,
          primaryMinor: paid,
          secondaryMinor: share,
          netMinor: netBalance,
          count: txCount,
          averageMinor: txCount > 0 ? Math.round(share / txCount) : 0,
        });

        rows.push({
          group: group.name,
          members: group.members.length,
          paidByYou: paid,
          yourShare: share,
          settled: settledIn + settledOut,
          netBalance,
        });
      }

      const overallNet = series.reduce((sum, s) => sum + (s.netMinor ?? 0), 0);
      const def = PREBUILT_REPORT_MAP.group_settlement;

      return {
        ...baseMeta,
        title: params.customTitle || def.title,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'category',
        metric: 'sum',
        dataSource: 'all',
        kpis: [
          { id: 'paid', label: 'Paid by You', valueMinor: totalPaid, unit: 'money', tone: 'accent' },
          { id: 'share', label: 'Your Split Share', valueMinor: totalShare, unit: 'money', tone: 'neutral' },
          { id: 'settled', label: 'Settlements Recorded', valueMinor: totalSettledNet, unit: 'money', tone: 'neutral' },
          {
            id: 'net',
            label: 'Net Receivable / Payable',
            valueMinor: overallNet,
            unit: 'money',
            tone: overallNet >= 0 ? 'positive' : 'negative',
          },
        ],
        series,
        seriesLabels: {
          primary: 'Paid by You',
          secondary: 'Your Share',
          net: 'Net Balance',
        },
        columns: [
          { key: 'group', label: 'Group', align: 'left', format: 'text' },
          { key: 'members', label: 'Members', align: 'right', format: 'count' },
          { key: 'paidByYou', label: 'Paid by You', align: 'right', format: 'money' },
          { key: 'yourShare', label: 'Your Share', align: 'right', format: 'money' },
          { key: 'settled', label: 'Settled', align: 'right', format: 'money' },
          { key: 'netBalance', label: 'Net Balance', align: 'right', format: 'money' },
        ],
        rows,
      };
    }

    case 'tax_helper': {
      const fyStart = dateWindow.from.getUTCFullYear();
      const [incomeByCat, expenseByCat, invPayouts, prevIncomeTotal] = await Promise.all([
        aggregateFlowInChunks({ source: 'income', userId, chunks, groupBy: 'category', filters: config.filters }),
        aggregateFlowInChunks({ source: 'expenses', userId, chunks, groupBy: 'category', filters: config.filters }),
        InvestmentTransactionModel.aggregate<{ _id: string; totalMinor: number; count: number }>([
          {
            $match: {
              userId,
              deletedAt: null,
              type: { $in: ['dividend', 'interest'] },
              date: { $gte: dateWindow.from, $lte: dateWindow.to },
            },
          },
          {
            $group: {
              _id: '$type',
              totalMinor: { $sum: '$price' },
              count: { $sum: 1 },
            },
          },
        ])
          .allowDiskUse(true)
          .exec(),
        compareChunks.length > 0
          ? aggregateTotalInChunks('income', userId, compareChunks, config.filters)
          : Promise.resolve(null),
      ]);

      const explicitDeductibleIds = new Set(config.filters.deductibleCategoryIds);
      const useExplicit = explicitDeductibleIds.size > 0;

      let interestFromIncome = 0;
      let dividendFromIncome = 0;
      let salaryAndEarned = 0;
      let otherIncome = 0;
      const incomeBySource: ReportTaxBreakdownDTO['incomeBySource'] = [];

      for (const bucket of incomeByCat.values()) {
        const catName = refs.categories.get(bucket.key)?.name ?? bucket.key;
        const lower = catName.toLowerCase();
        incomeBySource.push({
          source: bucket.key,
          categoryName: catName,
          amountMinor: bucket.sumMinor,
          count: bucket.count,
        });
        if (lower.includes('interest')) interestFromIncome += bucket.sumMinor;
        else if (lower.includes('dividend')) dividendFromIncome += bucket.sumMinor;
        else if (
          lower.includes('salary') ||
          lower.includes('freelance') ||
          lower.includes('business') ||
          lower.includes('bonus') ||
          lower.includes('consult')
        ) {
          salaryAndEarned += bucket.sumMinor;
        } else {
          otherIncome += bucket.sumMinor;
        }
      }

      const invMap = new Map(invPayouts.map((i) => [i._id, Math.trunc(i.totalMinor)]));
      const interestIncomeMinor = interestFromIncome + (invMap.get('interest') ?? 0);
      const dividendIncomeMinor = dividendFromIncome + (invMap.get('dividend') ?? 0);
      const grossIncomeMinor = salaryAndEarned + otherIncome + interestIncomeMinor + dividendIncomeMinor;

      const availableExpenseCategories: ReportTaxBreakdownDTO['availableExpenseCategories'] = [];
      const resolvedDeductibleIds: string[] = [];
      let deductibleTotalMinor = 0;

      for (const bucket of Array.from(expenseByCat.values()).sort((a, b) => b.sumMinor - a.sumMinor)) {
        const catName = refs.categories.get(bucket.key)?.name ?? bucket.key;
        const isFlagged = useExplicit
          ? explicitDeductibleIds.has(bucket.key)
          : isDefaultDeductibleCategoryName(catName);

        if (isFlagged) {
          resolvedDeductibleIds.push(bucket.key);
          deductibleTotalMinor += bucket.sumMinor;
        }
        availableExpenseCategories.push({
          id: bucket.key,
          name: catName,
          totalMinor: bucket.sumMinor,
          isFlaggedDeductible: isFlagged,
        });
      }

      const estimatedTaxableSurplusMinor = Math.max(0, grossIncomeMinor - deductibleTotalMinor);
      const taxBreakdown: ReportTaxBreakdownDTO = {
        financialYearLabel: dateWindow.label,
        financialYearStart: fyStart,
        grossIncomeMinor,
        salaryAndEarnedMinor: salaryAndEarned,
        interestIncomeMinor,
        dividendIncomeMinor,
        otherIncomeMinor: otherIncome,
        deductibleTotalMinor,
        estimatedTaxableSurplusMinor,
        deductibleCategoryIds: resolvedDeductibleIds,
        availableExpenseCategories,
        incomeBySource: incomeBySource.sort((a, b) => b.amountMinor - a.amountMinor),
      };

      const series: ReportSeriesPointDTO[] = [
        { key: 'earned', label: 'Salary & Earned', primaryMinor: salaryAndEarned, count: 1, averageMinor: salaryAndEarned },
        { key: 'interest', label: 'Interest Income', primaryMinor: interestIncomeMinor, count: 1, averageMinor: interestIncomeMinor },
        { key: 'dividends', label: 'Dividends', primaryMinor: dividendIncomeMinor, count: 1, averageMinor: dividendIncomeMinor },
        { key: 'other', label: 'Other Income', primaryMinor: otherIncome, count: 1, averageMinor: otherIncome },
        {
          key: 'deductible',
          label: 'Flagged Deductions',
          primaryMinor: deductibleTotalMinor,
          secondaryMinor: estimatedTaxableSurplusMinor,
          count: resolvedDeductibleIds.length,
          averageMinor:
            resolvedDeductibleIds.length > 0
              ? Math.round(deductibleTotalMinor / resolvedDeductibleIds.length)
              : 0,
        },
      ];

      const rows: ReportTableRowDTO[] = [
        ...incomeBySource.map((src) => ({
          section: 'Income Source',
          item: src.categoryName,
          count: src.count,
          amount: src.amountMinor,
          treatment: 'Taxable Income',
        })),
        ...(invMap.get('interest')
          ? [{ section: 'Investment Yield', item: 'Investment Interest Payouts', count: 1, amount: invMap.get('interest') ?? 0, treatment: 'Interest Income' }]
          : []),
        ...(invMap.get('dividend')
          ? [{ section: 'Investment Yield', item: 'Equity / MF Dividends', count: 1, amount: invMap.get('dividend') ?? 0, treatment: 'Dividend Income' }]
          : []),
        ...availableExpenseCategories
          .filter((cat) => cat.isFlaggedDeductible)
          .map((cat) => ({
            section: 'Deductible Category',
            item: cat.name,
            count: expenseByCat.get(cat.id)?.count ?? 0,
            amount: cat.totalMinor,
            treatment: 'Flagged Deductible',
          })),
      ];

      const def = PREBUILT_REPORT_MAP.tax_helper;
      return {
        ...baseMeta,
        title: params.customTitle || `${def.title} — ${dateWindow.label}`,
        subtitle: def.description,
        chartType: config.chartType || def.defaultChartType,
        groupBy: 'category',
        metric: 'sum',
        dataSource: 'all',
        kpis: [
          makeDeltaKpi('gross_income', 'FY Gross Income', grossIncomeMinor, prevIncomeTotal?.totalMinor ?? null, 'positive'),
          {
            id: 'deductibles',
            label: 'Flagged Deductibles',
            valueMinor: deductibleTotalMinor,
            unit: 'money',
            tone: 'accent',
            helperText: `${resolvedDeductibleIds.length} categories flagged`,
          },
          {
            id: 'interest_div',
            label: 'Interest & Dividends',
            valueMinor: interestIncomeMinor + dividendIncomeMinor,
            unit: 'money',
            tone: 'positive',
            helperText: 'Ledger + Investments',
          },
          {
            id: 'net_taxable',
            label: 'Net After Flagged Deductions',
            valueMinor: estimatedTaxableSurplusMinor,
            unit: 'money',
            tone: 'neutral',
          },
        ],
        series,
        seriesLabels: {
          primary: 'FY Amount',
        },
        columns: [
          { key: 'section', label: 'Section', align: 'left', format: 'text' },
          { key: 'item', label: 'Source / Category', align: 'left', format: 'text' },
          { key: 'treatment', label: 'Classification', align: 'left', format: 'text' },
          { key: 'count', label: 'Entries', align: 'right', format: 'count' },
          { key: 'amount', label: 'FY Total', align: 'right', format: 'money' },
        ],
        rows,
        taxBreakdown,
      };
    }

    case 'custom':
    default: {
      const groupBy = config.groupBy;
      const metric = config.metric;
      const dataSource = config.dataSource;

      const [expMap, incMap, cmpExpMap, cmpIncMap] = await Promise.all([
        dataSource === 'expenses' || dataSource === 'all'
          ? aggregateFlowInChunks({ source: 'expenses', userId, chunks, groupBy, filters: config.filters })
          : Promise.resolve(new Map<string, AggBucket>()),
        dataSource === 'income' || dataSource === 'all'
          ? aggregateFlowInChunks({ source: 'income', userId, chunks, groupBy, filters: config.filters })
          : Promise.resolve(new Map<string, AggBucket>()),
        compareChunks.length > 0 && (dataSource === 'expenses' || dataSource === 'all')
          ? aggregateFlowInChunks({ source: 'expenses', userId, chunks: compareChunks, groupBy, filters: config.filters })
          : Promise.resolve(new Map<string, AggBucket>()),
        compareChunks.length > 0 && (dataSource === 'income' || dataSource === 'all')
          ? aggregateFlowInChunks({ source: 'income', userId, chunks: compareChunks, groupBy, filters: config.filters })
          : Promise.resolve(new Map<string, AggBucket>()),
      ]);

      const allKeys = Array.from(new Set([...expMap.keys(), ...incMap.keys()]));
      const isTimeAxis = groupBy === 'day' || groupBy === 'week' || groupBy === 'month';
      const sortedKeys = isTimeAxis
        ? allKeys.sort()
        : allKeys.sort((a, b) => {
            const sumA = (expMap.get(a)?.sumMinor ?? 0) + (incMap.get(a)?.sumMinor ?? 0);
            const sumB = (expMap.get(b)?.sumMinor ?? 0) + (incMap.get(b)?.sumMinor ?? 0);
            return sumB - sumA;
          });

      let grandSum = 0;
      let grandCount = 0;
      let prevGrandSum = 0;

      const series: ReportSeriesPointDTO[] = sortedKeys.slice(0, 100).map((key) => {
        const exp = expMap.get(key);
        const inc = incMap.get(key);
        const sumMinor =
          dataSource === 'expenses'
            ? (exp?.sumMinor ?? 0)
            : dataSource === 'income'
              ? (inc?.sumMinor ?? 0)
              : (inc?.sumMinor ?? 0) + (exp?.sumMinor ?? 0);
        const count = (exp?.count ?? 0) + (inc?.count ?? 0);
        const avgMinor = count > 0 ? Math.round(sumMinor / count) : 0;

        const cmpExp = cmpExpMap.get(key)?.sumMinor ?? 0;
        const cmpInc = cmpIncMap.get(key)?.sumMinor ?? 0;
        const cmpSum =
          dataSource === 'expenses' ? cmpExp : dataSource === 'income' ? cmpInc : cmpInc + cmpExp;

        grandSum += sumMinor;
        grandCount += count;
        prevGrandSum += cmpSum;

        return {
          key,
          label: resolveBucketLabel(key, groupBy, refs),
          primaryMinor:
            dataSource === 'all'
              ? (inc?.sumMinor ?? 0)
              : metric === 'average'
                ? avgMinor
                : sumMinor,
          secondaryMinor: dataSource === 'all' ? (exp?.sumMinor ?? 0) : undefined,
          netMinor: dataSource === 'all' ? (inc?.sumMinor ?? 0) - (exp?.sumMinor ?? 0) : undefined,
          compareMinor: compareChunks.length > 0 ? cmpSum : undefined,
          count,
          averageMinor: avgMinor,
        };
      });

      const seriesTotal = series.reduce((acc, pt) => acc + pt.primaryMinor, 0);
      for (const pt of series) {
        pt.sharePercent = seriesTotal > 0 ? Math.round((pt.primaryMinor / seriesTotal) * 1000) / 10 : 0;
      }

      return {
        ...baseMeta,
        title: params.customTitle || `Custom ${REPORT_GROUP_BY_LABELS[groupBy]} Report`,
        subtitle: `Grouped by ${REPORT_GROUP_BY_LABELS[groupBy]} · Metric: ${REPORT_METRIC_LABELS[metric]}`,
        chartType: config.chartType,
        groupBy,
        metric,
        dataSource,
        kpis: [
          makeDeltaKpi(
            'custom_total',
            'Total Volume',
            grandSum,
            compareChunks.length > 0 ? prevGrandSum : null,
            dataSource === 'income' ? 'positive' : 'accent',
          ),
          {
            id: 'custom_count',
            label: 'Matching Transactions',
            numericValue: grandCount,
            unit: 'count',
            tone: 'neutral',
          },
          {
            id: 'custom_avg',
            label: 'Average Transaction',
            valueMinor: grandCount > 0 ? Math.round(grandSum / grandCount) : 0,
            unit: 'money',
            tone: 'neutral',
          },
          {
            id: 'custom_groups',
            label: `${REPORT_GROUP_BY_LABELS[groupBy]} Groups`,
            numericValue: series.length,
            unit: 'count',
            tone: 'neutral',
          },
        ],
        series,
        seriesLabels: {
          primary:
            dataSource === 'all'
              ? 'Income'
              : metric === 'count'
                ? 'Transactions'
                : metric === 'average'
                  ? 'Average Amount'
                  : dataSource === 'income'
                    ? 'Income'
                    : 'Expenses',
          secondary: dataSource === 'all' ? 'Expenses' : undefined,
          compare: compareWindow ? compareWindow.label : undefined,
        },
        columns: [
          { key: 'group', label: REPORT_GROUP_BY_LABELS[groupBy], align: 'left', format: 'text' },
          { key: 'total', label: 'Amount', align: 'right', format: 'money' },
          { key: 'count', label: 'Count', align: 'right', format: 'count' },
          { key: 'average', label: 'Average', align: 'right', format: 'money' },
          { key: 'share', label: 'Share', align: 'right', format: 'percent' },
        ],
        rows: series.map((pt) => ({
          group: pt.label,
          total: pt.primaryMinor,
          count: pt.count,
          average: pt.averageMinor,
          share: pt.sharePercent ?? 0,
        })),
      };
    }
  }
}

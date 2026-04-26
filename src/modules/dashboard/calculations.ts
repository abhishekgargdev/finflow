import {
  DASHBOARD_CHART_COLORS,
  DASHBOARD_LIMITS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  type DashboardRange,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import {
  summarizeLedgerTransactions,
  type LedgerEntryInput,
  type LedgerSummaryTotals,
} from '@/constants/ledger';
import { ROUTES } from '@/constants/routes';
import { resolveDateRange } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import type { CurrencyCode } from '@/constants/currencies';
import type {
  CashFlowWaterfallStepDTO,
  CategorySpendSliceDTO,
  DashboardAiInsightsDTO,
  DashboardBudgetRingDTO,
  DashboardInsightItemDTO,
  DashboardPreferencesDTO,
  FinancialHealthScoreDTO,
  HealthScoreFactorDTO,
  HeatmapDayDTO,
  IncomeExpensePointDTO,
  NetWorthTrendPointDTO,
  WeekdayPatternPointDTO,
} from '@/modules/dashboard/schema';

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface ResolvedDashboardRange {
  range: DashboardRange;
  label: string;
  comparisonLabel: string;
  fromUtc: Date;
  toUtc: Date;
  prevFromUtc: Date;
  prevToUtc: Date;
  cacheKey: string;
}

export interface DashboardRangeContext {
  timezone?: string;
  monthStartDay?: number;
  financialYearStartMonth?: number;
}

/**
 * Summarizes dashboard income, expense, transfer, debt, and investment totals
 * strictly using LEDGER_RULES so transfers and card payments never inflate P&L.
 */
export function aggregateDashboardLedgerTotals(
  entries: readonly LedgerEntryInput[],
): LedgerSummaryTotals {
  return summarizeLedgerTransactions(entries);
}

/**
 * Resolves exact UTC boundaries for the requested dashboard date range and an equal-length
 * previous period for accurate delta calculations.
 */
export function resolveDashboardDateRange(
  range: DashboardRange,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date(),
  context?: DashboardRangeContext,
): ResolvedDashboardRange {
  if (context?.timezone && (range === 'this_month' || range === 'custom')) {
    const resolved = resolveDateRange({
      preset: range === 'custom' ? 'custom' : 'month',
      now,
      timezone: context.timezone,
      monthStartDay: context.monthStartDay,
      financialYearStartMonth: context.financialYearStartMonth,
      customFrom,
      customTo,
      compareMode: 'previous_period',
    });

    return {
      range,
      label: resolved.label,
      comparisonLabel: range === 'custom' ? 'vs prior period' : 'vs last month',
      fromUtc: resolved.fromUtc,
      toUtc: resolved.toUtc,
      prevFromUtc: resolved.comparison?.fromUtc ?? resolved.fromUtc,
      prevToUtc: resolved.comparison?.toUtc ?? resolved.toUtc,
      cacheKey: `${range}:${resolved.fromDateKey}:${resolved.toDateKey}`,
    };
  }

  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();

  let fromUtc: Date;
  let toUtc: Date;
  let prevFromUtc: Date;
  let prevToUtc: Date;
  let label: string;
  let comparisonLabel: string;

  if (range === 'last_month') {
    fromUtc = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    toUtc = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0) - 1);
    prevFromUtc = new Date(Date.UTC(year, month - 2, 1, 0, 0, 0, 0));
    prevToUtc = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - 1);
    label = `${MONTH_SHORT_NAMES[fromUtc.getUTCMonth()]} ${fromUtc.getUTCFullYear()}`;
    comparisonLabel = 'vs prior month';
  } else if (range === '3m') {
    fromUtc = new Date(Date.UTC(year, month - 2, 1, 0, 0, 0, 0));
    toUtc = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    prevFromUtc = new Date(Date.UTC(year, month - 5, 1, 0, 0, 0, 0));
    prevToUtc = new Date(fromUtc.getTime() - 1);
    label = 'Last 3 Months';
    comparisonLabel = 'vs previous 3M';
  } else if (range === '6m') {
    fromUtc = new Date(Date.UTC(year, month - 5, 1, 0, 0, 0, 0));
    toUtc = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    prevFromUtc = new Date(Date.UTC(year, month - 11, 1, 0, 0, 0, 0));
    prevToUtc = new Date(fromUtc.getTime() - 1);
    label = 'Last 6 Months';
    comparisonLabel = 'vs previous 6M';
  } else if (range === 'ytd') {
    fromUtc = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    toUtc = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    const spanMs = toUtc.getTime() - fromUtc.getTime();
    prevFromUtc = new Date(Date.UTC(year - 1, 0, 1, 0, 0, 0, 0));
    prevToUtc = new Date(prevFromUtc.getTime() + spanMs);
    label = `YTD ${year}`;
    comparisonLabel = `vs YTD ${year - 1}`;
  } else if (range === 'custom' && customFrom && customTo) {
    const parsedFrom = new Date(customFrom);
    const parsedTo = new Date(customTo);
    fromUtc = new Date(
      Date.UTC(parsedFrom.getUTCFullYear(), parsedFrom.getUTCMonth(), parsedFrom.getUTCDate(), 0, 0, 0, 0),
    );
    toUtc = new Date(
      Date.UTC(parsedTo.getUTCFullYear(), parsedTo.getUTCMonth(), parsedTo.getUTCDate(), 23, 59, 59, 999),
    );
    const spanMs = Math.max(24 * 60 * 60 * 1000 - 1, toUtc.getTime() - fromUtc.getTime());
    prevToUtc = new Date(fromUtc.getTime() - 1);
    prevFromUtc = new Date(prevToUtc.getTime() - spanMs);
    label = `${fromUtc.toISOString().slice(0, 10)} – ${toUtc.toISOString().slice(0, 10)}`;
    comparisonLabel = 'vs prior period';
  } else {
    // Default: this_month
    fromUtc = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    toUtc = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    prevFromUtc = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const prevMonthEndDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    prevToUtc = new Date(
      Date.UTC(year, month - 1, Math.min(day, prevMonthEndDay), 23, 59, 59, 999),
    );
    label = `${MONTH_SHORT_NAMES[month]} ${year}`;
    comparisonLabel = 'vs last month';
  }

  const cacheKey = `${range}:${fromUtc.toISOString().slice(0, 10)}:${toUtc.toISOString().slice(0, 10)}`;

  return {
    range,
    label,
    comparisonLabel,
    fromUtc,
    toUtc,
    prevFromUtc,
    prevToUtc,
    cacheKey,
  };
}

/**
 * Computes percentage change between current and previous integer minor-unit figures.
 * Returns null when both periods are zero so UI avoids misleading 0% or Infinity deltas.
 */
export function computeDeltaPercent(currentMinor: number, previousMinor: number): number | null {
  const cur = Math.trunc(currentMinor);
  const prev = Math.trunc(previousMinor);
  if (prev === 0) {
    if (cur === 0) return null;
    return cur > 0 ? 100 : -100;
  }
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  return Math.round(pct * 10) / 10;
}

/**
 * Computes savings rate percentage rounded to 1 decimal place.
 */
export function computeSavingsRate(incomeMinor: number, expenseMinor: number): number {
  const inc = Math.trunc(incomeMinor);
  const exp = Math.trunc(expenseMinor);
  if (inc <= 0) return 0;
  const rate = ((inc - exp) / inc) * 100;
  return Math.round(Math.max(-100, Math.min(100, rate)) * 10) / 10;
}

/**
 * Normalizes persisted widget order/visibility against the canonical widget registry so newly
 * added widgets always appear and removed/unknown IDs are discarded safely.
 */
export function normalizeDashboardPreferences(
  raw?: { order?: readonly string[]; hidden?: readonly string[] } | null,
): DashboardPreferencesDTO {
  const validSet = new Set<string>(DASHBOARD_WIDGET_IDS);
  const order: DashboardWidgetId[] = [];
  const seen = new Set<DashboardWidgetId>();

  if (Array.isArray(raw?.order)) {
    for (const item of raw.order) {
      if (validSet.has(item)) {
        const typed = item as DashboardWidgetId;
        if (!seen.has(typed)) {
          seen.add(typed);
          order.push(typed);
        }
      }
    }
  }

  for (const fallbackId of DEFAULT_DASHBOARD_WIDGET_ORDER) {
    if (!seen.has(fallbackId)) {
      seen.add(fallbackId);
      order.push(fallbackId);
    }
  }

  const hiddenSet = new Set<DashboardWidgetId>();
  if (Array.isArray(raw?.hidden)) {
    for (const item of raw.hidden) {
      if (validSet.has(item)) {
        hiddenSet.add(item as DashboardWidgetId);
      }
    }
  }

  return {
    order,
    hidden: [...hiddenSet],
  };
}

/**
 * Builds cash flow waterfall bars: Total Income -> Top 4 Expense Categories -> Other Expenses -> Net Savings.
 */
export function buildCashFlowWaterfall(
  incomeMinor: number,
  categorySlices: readonly CategorySpendSliceDTO[],
): CashFlowWaterfallStepDTO[] {
  const income = Math.max(0, Math.trunc(incomeMinor));
  const totalExpenses = categorySlices.reduce((sum, item) => sum + Math.max(0, item.totalMinor), 0);

  if (income === 0 && totalExpenses === 0) {
    return [];
  }

  const steps: CashFlowWaterfallStepDTO[] = [
    {
      id: 'income',
      label: 'Income',
      kind: 'income',
      amountMinor: income,
      rangeStartMinor: 0,
      rangeEndMinor: income,
    },
  ];

  let running = income;
  const topFour = categorySlices.slice(0, 4);
  const restMinor = categorySlices
    .slice(4)
    .reduce((sum, item) => sum + Math.max(0, item.totalMinor), 0);

  for (const cat of topFour) {
    if (cat.totalMinor <= 0) continue;
    const next = running - cat.totalMinor;
    steps.push({
      id: `cat:${cat.categoryId}`,
      label: cat.name.length > 14 ? `${cat.name.slice(0, 12)}…` : cat.name,
      kind: 'expense',
      amountMinor: -cat.totalMinor,
      rangeStartMinor: Math.min(running, next),
      rangeEndMinor: Math.max(running, next),
    });
    running = next;
  }

  if (restMinor > 0) {
    const next = running - restMinor;
    steps.push({
      id: 'other_expenses',
      label: 'Other',
      kind: 'expense',
      amountMinor: -restMinor,
      rangeStartMinor: Math.min(running, next),
      rangeEndMinor: Math.max(running, next),
    });
    running = next;
  }

  steps.push({
    id: 'net_savings',
    label: 'Net Savings',
    kind: 'net',
    amountMinor: running,
    rangeStartMinor: Math.min(0, running),
    rangeEndMinor: Math.max(0, running),
  });

  return steps;
}

/**
 * Generates a contiguous GitHub-style daily heatmap grid over the lookback window with quartile intensity levels 0..4.
 */
export function buildSpendingHeatmap(
  dailyBuckets: ReadonlyArray<{ dateKey: string; totalMinor: number; count: number }>,
  lookbackDays: number = DASHBOARD_LIMITS.HEATMAP_LOOKBACK_DAYS,
  now: Date = new Date(),
): { heatmap: HeatmapDayDTO[]; maxDailyMinor: number } {
  const bucketMap = new Map(dailyBuckets.map((b) => [b.dateKey, b]));
  const nonZeroValues = dailyBuckets
    .map((b) => Math.max(0, Math.trunc(b.totalMinor)))
    .filter((v) => v > 0);
  const maxDailyMinor = nonZeroValues.length > 0 ? Math.max(...nonZeroValues) : 0;

  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startUtc = new Date(todayUtc.getTime() - (lookbackDays - 1) * 24 * 60 * 60 * 1000);

  const heatmap: HeatmapDayDTO[] = [];
  for (let i = 0; i < lookbackDays; i += 1) {
    const cur = new Date(startUtc.getTime() + i * 24 * 60 * 60 * 1000);
    const dateKey = cur.toISOString().slice(0, 10);
    const entry = bucketMap.get(dateKey);
    const totalMinor = Math.max(0, Math.trunc(entry?.totalMinor ?? 0));
    const count = entry?.count ?? 0;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (totalMinor > 0 && maxDailyMinor > 0) {
      const ratio = totalMinor / maxDailyMinor;
      if (ratio >= 0.75) level = 4;
      else if (ratio >= 0.5) level = 3;
      else if (ratio >= 0.25) level = 2;
      else level = 1;
    }

    heatmap.push({ dateKey, totalMinor, count, level });
  }

  return { heatmap, maxDailyMinor };
}

/**
 * Builds Monday..Sunday spending pattern metrics from aggregated MongoDB `$dayOfWeek` buckets (1=Sun..7=Sat).
 */
export function buildWeekdayPattern(
  mongoDayBuckets: ReadonlyArray<{ mongoDayOfWeek: number; totalMinor: number; count: number }>,
): { weekdays: WeekdayPatternPointDTO[]; peakWeekday: string | null } {
  // Convert Mongo $dayOfWeek (1=Sun, 2=Mon .. 7=Sat) to 0=Mon .. 6=Sun
  const map = new Map<number, { totalMinor: number; count: number }>();
  for (const row of mongoDayBuckets) {
    const idx = (row.mongoDayOfWeek + 5) % 7;
    const prev = map.get(idx) ?? { totalMinor: 0, count: 0 };
    map.set(idx, {
      totalMinor: prev.totalMinor + Math.max(0, Math.trunc(row.totalMinor)),
      count: prev.count + row.count,
    });
  }

  const weekdays: WeekdayPatternPointDTO[] = WEEKDAY_LABELS.map((label, dayIndex) => {
    const entry = map.get(dayIndex) ?? { totalMinor: 0, count: 0 };
    return {
      dayIndex,
      label,
      totalMinor: entry.totalMinor,
      averageMinor: entry.count > 0 ? Math.round(entry.totalMinor / entry.count) : 0,
      count: entry.count,
    };
  });

  const sorted = [...weekdays].sort((a, b) => b.totalMinor - a.totalMinor);
  const peakWeekday = sorted[0] && sorted[0].totalMinor > 0 ? sorted[0].label : null;

  return { weekdays, peakWeekday };
}

/**
 * Reconstructs a 6-month net worth trend working backward from current net worth using monthly net flows.
 */
export function buildNetWorthTrend(
  currentNetWorthMinor: number,
  monthlyFlows: ReadonlyArray<{ monthKey: string; netDeltaMinor: number }>,
  monthsCount = 6,
  now: Date = new Date(),
): NetWorthTrendPointDTO[] {
  const flowMap = new Map(monthlyFlows.map((f) => [f.monthKey, Math.trunc(f.netDeltaMinor)]));
  const keys: Array<{ monthKey: string; label: string }> = [];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    keys.push({ monthKey: key, label: MONTH_SHORT_NAMES[d.getUTCMonth()] });
  }

  // Work backward from end of current month
  const points = new Array<NetWorthTrendPointDTO>(keys.length);
  let running = Math.trunc(currentNetWorthMinor);
  for (let i = keys.length - 1; i >= 0; i -= 1) {
    points[i] = {
      monthKey: keys[i].monthKey,
      label: keys[i].label,
      netWorthMinor: running,
    };
    const flow = flowMap.get(keys[i].monthKey) ?? 0;
    running -= flow;
  }

  return points;
}

export interface HealthScoreInputs {
  incomeMinor: number;
  expenseMinor: number;
  liquidBalanceMinor: number;
  monthlyBurnMinor: number;
  creditUsedMinor: number;
  creditLimitMinor: number;
  budgetsTotal: number;
  budgetsExceeded: number;
  budgetsWarning: number;
  overdueLendingCount: number;
}

/**
 * Computes a transparent, deterministic 0–100 Financial Health Score from 5 real financial pillars:
 * Savings Rate (30), Budget Discipline (25), Credit Utilization (20), Emergency Runway (15), Overdue Control (10).
 */
export function computeFinancialHealthScore(inputs: HealthScoreInputs): FinancialHealthScoreDTO {
  const savingsRate = computeSavingsRate(inputs.incomeMinor, inputs.expenseMinor);

  // 1. Savings Rate (30 pts): >= 30% -> 30, 20% -> 24, 10% -> 16, 0% -> 6, negative -> 0
  let savingsScore = 0;
  if (inputs.incomeMinor === 0 && inputs.expenseMinor === 0) {
    savingsScore = 15;
  } else if (savingsRate >= 30) {
    savingsScore = 30;
  } else if (savingsRate >= 0) {
    savingsScore = Math.round((savingsRate / 30) * 30);
  }

  // 2. Budget Discipline (25 pts)
  let budgetScore = 20;
  let budgetDetail = 'No monthly budgets configured yet';
  if (inputs.budgetsTotal > 0) {
    const compliantRatio = Math.max(
      0,
      (inputs.budgetsTotal - inputs.budgetsExceeded - inputs.budgetsWarning * 0.4) /
        inputs.budgetsTotal,
    );
    budgetScore = Math.round(compliantRatio * 25);
    budgetDetail =
      inputs.budgetsExceeded > 0
        ? `${inputs.budgetsExceeded} of ${inputs.budgetsTotal} budgets exceeded`
        : inputs.budgetsWarning > 0
          ? `${inputs.budgetsWarning} budget(s) above warning threshold`
          : `All ${inputs.budgetsTotal} monthly budgets on track`;
  }

  // 3. Credit Utilization (20 pts): <=10% -> 20, <=30% -> 17, <=50% -> 11, <=75% -> 6, >75% -> 2
  let creditScore = 20;
  let creditDetail = 'No credit card debt active';
  if (inputs.creditLimitMinor > 0) {
    const util = (inputs.creditUsedMinor / inputs.creditLimitMinor) * 100;
    if (util <= 10) creditScore = 20;
    else if (util <= 30) creditScore = 17;
    else if (util <= 50) creditScore = 11;
    else if (util <= 75) creditScore = 6;
    else creditScore = 2;
    creditDetail = `${util.toFixed(1)}% of total credit limit used`;
  }

  // 4. Emergency Runway (15 pts): >=6 months -> 15, proportional below
  let runwayScore = 10;
  let runwayDetail = 'Track expenses to estimate emergency runway';
  if (inputs.monthlyBurnMinor > 0) {
    const months = Math.max(0, inputs.liquidBalanceMinor / inputs.monthlyBurnMinor);
    runwayScore = Math.min(15, Math.round((months / 6) * 15));
    runwayDetail = `~${months.toFixed(1)} months of liquid expense coverage`;
  } else if (inputs.liquidBalanceMinor > 0) {
    runwayScore = 15;
    runwayDetail = 'Positive liquid cash reserves';
  }

  // 5. Overdue & Debt Hygiene (10 pts)
  const overdueScore = Math.max(0, 10 - inputs.overdueLendingCount * 4);
  const overdueDetail =
    inputs.overdueLendingCount === 0
      ? 'Zero overdue loans or receivables'
      : `${inputs.overdueLendingCount} overdue lending item(s) need attention`;

  const factors: HealthScoreFactorDTO[] = [
    {
      id: 'savings_rate',
      label: 'Savings Rate',
      score: savingsScore,
      maxScore: 30,
      status: savingsScore >= 22 ? 'strong' : savingsScore >= 12 ? 'moderate' : 'needs_attention',
      detail:
        inputs.incomeMinor > 0
          ? `${savingsRate.toFixed(1)}% saved this period`
          : 'Log income to measure savings rate',
    },
    {
      id: 'budget_discipline',
      label: 'Budget Discipline',
      score: budgetScore,
      maxScore: 25,
      status: budgetScore >= 20 ? 'strong' : budgetScore >= 13 ? 'moderate' : 'needs_attention',
      detail: budgetDetail,
    },
    {
      id: 'credit_utilization',
      label: 'Credit Utilization',
      score: creditScore,
      maxScore: 20,
      status: creditScore >= 16 ? 'strong' : creditScore >= 10 ? 'moderate' : 'needs_attention',
      detail: creditDetail,
    },
    {
      id: 'emergency_runway',
      label: 'Liquid Runway',
      score: runwayScore,
      maxScore: 15,
      status: runwayScore >= 11 ? 'strong' : runwayScore >= 6 ? 'moderate' : 'needs_attention',
      detail: runwayDetail,
    },
    {
      id: 'overdue_control',
      label: 'Payment Timeliness',
      score: overdueScore,
      maxScore: 10,
      status: overdueScore >= 8 ? 'strong' : overdueScore >= 5 ? 'moderate' : 'needs_attention',
      detail: overdueDetail,
    },
  ];

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      factors.reduce((sum, f) => sum + f.score, 0),
    ),
  );

  const band: FinancialHealthScoreDTO['band'] =
    totalScore >= 80
      ? 'Excellent'
      : totalScore >= 65
        ? 'Healthy'
        : totalScore >= 45
          ? 'Fair'
          : 'Needs Focus';

  return { score: totalScore, band, factors };
}

/**
 * Produces 3 grounded, number-accurate insights + 1 concrete recommended action strictly from
 * aggregated database metrics (never fabricating figures).
 */
export function buildGroundedDashboardInsights(params: {
  currency: CurrencyCode;
  incomeMinor: number;
  expenseMinor: number;
  expenseDeltaPercent: number | null;
  savingsRate: number;
  topCategory: CategorySpendSliceDTO | null;
  overBudgets: readonly DashboardBudgetRingDTO[];
  upcomingCount: number;
  upcomingTotalMinor: number;
}): DashboardAiInsightsDTO {
  const { currency } = params;
  const insights: DashboardInsightItemDTO[] = [];

  if (params.incomeMinor > 0 || params.expenseMinor > 0) {
    const netMinor = params.incomeMinor - params.expenseMinor;
    insights.push({
      id: 'savings_pace',
      tone: netMinor >= 0 ? 'positive' : 'warning',
      title:
        netMinor >= 0
          ? `Savings rate at ${params.savingsRate.toFixed(1)}%`
          : 'Expenses exceeded income in this window',
      detail:
        netMinor >= 0
          ? `You retained ${formatMoney(netMinor, { currency })} after ${formatMoney(params.expenseMinor, { currency })} in expenses.`
          : `Outflows exceeded inflows by ${formatMoney(Math.abs(netMinor), { currency })} during the selected range.`,
    });
  } else {
    insights.push({
      id: 'get_started',
      tone: 'neutral',
      title: 'Start logging cash flow',
      detail: 'Add your first income and expense entries to unlock live spending velocity and savings forecasts.',
    });
  }

  if (params.topCategory) {
    insights.push({
      id: 'top_category',
      tone: params.topCategory.sharePercent >= 40 ? 'warning' : 'neutral',
      title: `${params.topCategory.name} leads spending (${params.topCategory.sharePercent.toFixed(0)}%)`,
      detail: `${formatMoney(params.topCategory.totalMinor, { currency })} across ${params.topCategory.count} transaction(s)${
        params.expenseDeltaPercent !== null
          ? `; overall expenses ${params.expenseDeltaPercent >= 0 ? 'up' : 'down'} ${Math.abs(params.expenseDeltaPercent).toFixed(1)}% vs prior period.`
          : '.'
      }`,
    });
  } else {
    insights.push({
      id: 'category_baseline',
      tone: 'neutral',
      title: 'Category breakdown awaiting data',
      detail: 'Categorize expenses to spot high-share spending buckets automatically.',
    });
  }

  if (params.overBudgets.length > 0) {
    const topOver = params.overBudgets[0];
    insights.push({
      id: 'budget_alert',
      tone: 'warning',
      title: `${params.overBudgets.length} monthly budget(s) exceeded`,
      detail: `${topOver.label} is over cap by ${formatMoney(topOver.overBudgetMinor, { currency })} (${topOver.percentUsed.toFixed(0)}% used).`,
    });
  } else if (params.upcomingCount > 0) {
    insights.push({
      id: 'upcoming_commitments',
      tone: 'neutral',
      title: `${params.upcomingCount} bill(s) due in the next 30 days`,
      detail: `Reserve ${formatMoney(params.upcomingTotalMinor, { currency })} for upcoming recurring charges and credit card dues.`,
    });
  } else {
    insights.push({
      id: 'budgets_clear',
      tone: 'positive',
      title: 'Zero overdue or over-budget alerts',
      detail: 'All configured spending limits and upcoming due dates are currently under control.',
    });
  }

  const recommendedAction =
    params.overBudgets.length > 0
      ? {
          title: `Review ${params.overBudgets[0].label} spending`,
          description: `Audit recent expenses in ${params.overBudgets[0].label} or adjust your monthly threshold to stay on target.`,
          href: ROUTES.BUDGETS,
          ctaLabel: 'Open Budgets',
        }
      : params.upcomingCount > 0
        ? {
            title: 'Verify liquidity for upcoming dues',
            description: `Ensure at least ${formatMoney(params.upcomingTotalMinor, { currency })} is available across your primary payment accounts.`,
            href: ROUTES.ACCOUNTS,
            ctaLabel: 'Review Accounts',
          }
        : {
            title: 'Automate your recurring bills & income',
            description: 'Configure monthly budgets and recurring subscriptions so FinFlow tracks your runway automatically.',
            href: ROUTES.EXPENSES,
            ctaLabel: 'Manage Expenses',
          };

  return {
    insights: insights.slice(0, 3),
    recommendedAction,
    disclaimer: DASHBOARD_LIMITS.FINANCIAL_ADVICE_DISCLAIMER,
  };
}

/**
 * Picks a deterministic semantic chart color for a slice index.
 */
export function pickDashboardChartColor(index: number): string {
  return DASHBOARD_CHART_COLORS[index % DASHBOARD_CHART_COLORS.length];
}

/**
 * Merges sparse daily or monthly income/expense aggregation buckets into a continuous sorted series.
 */
export function mergeIncomeExpenseSeries(
  incomeBuckets: ReadonlyArray<{ key: string; totalMinor: number }>,
  expenseBuckets: ReadonlyArray<{ key: string; totalMinor: number }>,
  mode: 'monthly' | 'daily',
): IncomeExpensePointDTO[] {
  const map = new Map<string, { incomeMinor: number; expenseMinor: number }>();

  for (const row of incomeBuckets) {
    const cur = map.get(row.key) ?? { incomeMinor: 0, expenseMinor: 0 };
    cur.incomeMinor += Math.max(0, Math.trunc(row.totalMinor));
    map.set(row.key, cur);
  }

  for (const row of expenseBuckets) {
    const cur = map.get(row.key) ?? { incomeMinor: 0, expenseMinor: 0 };
    cur.expenseMinor += Math.max(0, Math.trunc(row.totalMinor));
    map.set(row.key, cur);
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, vals]) => {
      let label = key;
      if (mode === 'monthly' && /^\d{4}-\d{2}$/.test(key)) {
        const [, m] = key.split('-').map(Number);
        label = MONTH_SHORT_NAMES[(m - 1) % 12] ?? key;
      } else if (mode === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
        const [, m, d] = key.split('-').map(Number);
        label = `${MONTH_SHORT_NAMES[(m - 1) % 12]} ${d}`;
      }

      return {
        key,
        label,
        incomeMinor: vals.incomeMinor,
        expenseMinor: vals.expenseMinor,
        netSavingsMinor: vals.incomeMinor - vals.expenseMinor,
      };
    });
}

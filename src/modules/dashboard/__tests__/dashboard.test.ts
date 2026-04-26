import { describe, expect, test } from 'bun:test';
import {
  DASHBOARD_LIMITS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
} from '@/constants/dashboard';
import {
  buildCashFlowWaterfall,
  buildGroundedDashboardInsights,
  buildNetWorthTrend,
  buildSpendingHeatmap,
  buildWeekdayPattern,
  computeDeltaPercent,
  computeFinancialHealthScore,
  computeSavingsRate,
  mergeIncomeExpenseSeries,
  normalizeDashboardPreferences,
  resolveDashboardDateRange,
} from '@/modules/dashboard/calculations';
import {
  dashboardAdvisorQuestionSchema,
  dashboardQuerySchema,
  updateDashboardPreferencesSchema,
} from '@/modules/dashboard/schema';

describe('Dashboard Date Ranges & Delta Math', () => {
  const fixedNow = new Date('2026-12-15T12:00:00.000Z');

  test('resolves this_month with matching day-of-month prior period', () => {
    const res = resolveDashboardDateRange('this_month', undefined, undefined, fixedNow);
    expect(res.fromUtc.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(res.toUtc.toISOString()).toBe('2026-12-15T23:59:59.999Z');
    expect(res.prevFromUtc.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(res.prevToUtc.toISOString()).toBe('2026-11-15T23:59:59.999Z');
    expect(res.label).toBe('Dec 2026');
  });

  test('resolves last_month, 3m, 6m, ytd, and custom ranges cleanly', () => {
    const lastMonth = resolveDashboardDateRange('last_month', undefined, undefined, fixedNow);
    expect(lastMonth.fromUtc.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(lastMonth.toUtc.toISOString()).toBe('2026-11-30T23:59:59.999Z');
    expect(lastMonth.prevFromUtc.toISOString()).toBe('2026-10-01T00:00:00.000Z');

    const threeM = resolveDashboardDateRange('3m', undefined, undefined, fixedNow);
    expect(threeM.fromUtc.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(threeM.prevFromUtc.toISOString()).toBe('2026-07-01T00:00:00.000Z');

    const sixM = resolveDashboardDateRange('6m', undefined, undefined, fixedNow);
    expect(sixM.fromUtc.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(sixM.prevFromUtc.toISOString()).toBe('2026-01-01T00:00:00.000Z');

    const ytd = resolveDashboardDateRange('ytd', undefined, undefined, fixedNow);
    expect(ytd.fromUtc.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(ytd.prevFromUtc.toISOString()).toBe('2025-01-01T00:00:00.000Z');

    const custom = resolveDashboardDateRange('custom', '2026-09-01', '2026-09-10', fixedNow);
    expect(custom.fromUtc.toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(custom.toUtc.toISOString()).toBe('2026-09-10T23:59:59.999Z');
    expect(custom.prevToUtc.toISOString()).toBe('2026-08-31T23:59:59.999Z');
  });

  test('computes delta percentages and savings rate safely in minor units', () => {
    expect(computeDeltaPercent(0, 0)).toBeNull();
    expect(computeDeltaPercent(50000, 0)).toBe(100);
    expect(computeDeltaPercent(-50000, 0)).toBe(-100);
    expect(computeDeltaPercent(125000, 100000)).toBe(25);
    expect(computeDeltaPercent(75000, 100000)).toBe(-25);

    expect(computeSavingsRate(0, 50000)).toBe(0);
    expect(computeSavingsRate(100000, 40000)).toBe(60);
    expect(computeSavingsRate(100000, 130000)).toBe(-30);
  });
});

describe('Dashboard Preferences & Chart Builders', () => {
  test('normalizes persisted preferences by deduplicating, dropping unknown IDs, and appending new widgets', () => {
    const prefs = normalizeDashboardPreferences({
      order: ['health_score', 'kpi_summary', 'unknown_widget', 'health_score'],
      hidden: ['lending_snapshot', 'unknown_hidden'],
    });
    expect(prefs.order[0]).toBe('health_score');
    expect(prefs.order[1]).toBe('kpi_summary');
    expect(prefs.order).toHaveLength(DASHBOARD_WIDGET_IDS.length);
    expect(new Set(prefs.order).size).toBe(DEFAULT_DASHBOARD_WIDGET_ORDER.length);
    expect(prefs.hidden).toEqual(['lending_snapshot']);
  });

  test('builds waterfall from income through top 4 categories + other to net savings', () => {
    const slices = [
      { categoryId: '1', name: 'Rent', color: '#38BDF8', totalMinor: 20000, count: 1, sharePercent: 40 },
      { categoryId: '2', name: 'Food', color: '#22C55E', totalMinor: 10000, count: 5, sharePercent: 20 },
      { categoryId: '3', name: 'Bills', color: '#F59E0B', totalMinor: 8000, count: 2, sharePercent: 16 },
      { categoryId: '4', name: 'Travel', color: '#A78BFA', totalMinor: 7000, count: 2, sharePercent: 14 },
      { categoryId: '5', name: 'Shopping', color: '#FB7185', totalMinor: 5000, count: 3, sharePercent: 10 },
    ];
    const wf = buildCashFlowWaterfall(100000, slices);
    expect(wf[0].id).toBe('income');
    expect(wf[0].amountMinor).toBe(100000);
    expect(wf.some((s) => s.id === 'other_expenses' && s.amountMinor === -5000)).toBe(true);
    const last = wf[wf.length - 1];
    expect(last.id).toBe('net_savings');
    expect(last.amountMinor).toBe(50000);
  });

  test('builds contiguous 91-day heatmap and Monday..Sunday weekday pattern', () => {
    const now = new Date('2026-12-11T00:00:00.000Z');
    const { heatmap, maxDailyMinor } = buildSpendingHeatmap(
      [
        { dateKey: '2026-12-11', totalMinor: 100000, count: 2 },
        { dateKey: '2026-12-10', totalMinor: 25000, count: 1 },
      ],
      91,
      now,
    );
    expect(heatmap).toHaveLength(91);
    expect(maxDailyMinor).toBe(100000);
    expect(heatmap[heatmap.length - 1].level).toBe(4);
    expect(heatmap[heatmap.length - 2].level).toBe(2);

    // Mongo $dayOfWeek: 1=Sun, 7=Sat
    const pattern = buildWeekdayPattern([
      { mongoDayOfWeek: 7, totalMinor: 90000, count: 3 },
      { mongoDayOfWeek: 1, totalMinor: 40000, count: 2 },
    ]);
    expect(pattern.weekdays).toHaveLength(7);
    expect(pattern.peakWeekday).toBe('Sat');
    expect(pattern.weekdays[5].averageMinor).toBe(30000);
  });

  test('reconstructs 6-month net worth trend backward from current net worth', () => {
    const trend = buildNetWorthTrend(
      500000,
      [
        { monthKey: '2026-12', netDeltaMinor: 50000 },
        { monthKey: '2026-11', netDeltaMinor: 30000 },
      ],
      3,
      new Date('2026-12-11T00:00:00.000Z'),
    );
    expect(trend).toHaveLength(3);
    expect(trend[2].netWorthMinor).toBe(500000);
    expect(trend[1].netWorthMinor).toBe(450000);
    expect(trend[0].netWorthMinor).toBe(420000);
  });

  test('merges income and expense buckets into sorted series with net savings', () => {
    const series = mergeIncomeExpenseSeries(
      [{ key: '2026-11', totalMinor: 100000 }],
      [
        { key: '2026-11', totalMinor: 45000 },
        { key: '2026-12', totalMinor: 20000 },
      ],
      'monthly',
    );
    expect(series).toHaveLength(2);
    expect(series[0].label).toBe('Nov');
    expect(series[0].netSavingsMinor).toBe(55000);
    expect(series[1].netSavingsMinor).toBe(-20000);
  });
});

describe('Financial Health Score, Grounded Insights & Zod Schemas', () => {
  test('scores strong finances in Excellent band and strained finances in Needs Focus', () => {
    const excellent = computeFinancialHealthScore({
      incomeMinor: 20000000,
      expenseMinor: 10000000,
      liquidBalanceMinor: 70000000,
      monthlyBurnMinor: 10000000,
      creditUsedMinor: 1000000,
      creditLimitMinor: 20000000,
      budgetsTotal: 4,
      budgetsExceeded: 0,
      budgetsWarning: 0,
      overdueLendingCount: 0,
    });
    expect(excellent.score).toBe(100);
    expect(excellent.band).toBe('Excellent');
    expect(excellent.factors).toHaveLength(5);

    const strained = computeFinancialHealthScore({
      incomeMinor: 10000000,
      expenseMinor: 12000000,
      liquidBalanceMinor: 1000000,
      monthlyBurnMinor: 12000000,
      creditUsedMinor: 18000000,
      creditLimitMinor: 20000000,
      budgetsTotal: 2,
      budgetsExceeded: 2,
      budgetsWarning: 0,
      overdueLendingCount: 3,
    });
    expect(strained.score).toBeLessThan(20);
    expect(strained.band).toBe('Needs Focus');
  });

  test('produces exactly 3 grounded insights and educational disclaimer', () => {
    const result = buildGroundedDashboardInsights({
      currency: 'INR',
      incomeMinor: 10000000,
      expenseMinor: 6000000,
      expenseDeltaPercent: -5.2,
      savingsRate: 40,
      topCategory: {
        categoryId: 'rent',
        name: 'Rent',
        color: '#38BDF8',
        totalMinor: 3000000,
        count: 1,
        sharePercent: 50,
      },
      overBudgets: [],
      upcomingCount: 2,
      upcomingTotalMinor: 1500000,
    });

    expect(result.insights).toHaveLength(3);
    expect(result.disclaimer).toBe(DASHBOARD_LIMITS.FINANCIAL_ADVICE_DISCLAIMER);
    expect(result.recommendedAction.href).toBe('/accounts');
  });

  test('validates dashboard query, preferences, and advisor question Zod schemas', () => {
    expect(dashboardQuerySchema.safeParse({ range: 'this_month' }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({ range: 'custom' }).success).toBe(false);
    expect(
      dashboardQuerySchema.safeParse({
        range: 'custom',
        from: '2026-12-10',
        to: '2026-12-01',
      }).success,
    ).toBe(false);

    expect(
      updateDashboardPreferencesSchema.safeParse({
        order: ['kpi_summary', 'kpi_summary'],
        hidden: [],
      }).success,
    ).toBe(false);

    expect(
      dashboardAdvisorQuestionSchema.safeParse({
        question: 'How is my savings rate trending?',
        range: '3m',
      }).success,
    ).toBe(true);
    expect(
      dashboardAdvisorQuestionSchema.safeParse({
        question: 'Hi',
      }).success,
    ).toBe(false);
  });
});

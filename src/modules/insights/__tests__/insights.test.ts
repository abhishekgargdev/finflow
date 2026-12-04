import { describe, expect, it } from 'bun:test';
import { INSIGHTS_LIMITS, INSIGHTS_TEMPLATES } from '@/constants/insights';
import {
  evaluateFormulaAst,
  parseFormula,
  validateFormula,
} from '@/modules/insights/expression-parser';
import {
  addWidgetToLayout,
  buildDefaultOverviewWidgets,
  deriveBreakpointLayouts,
  removeWidgetFromLayout,
  reorderDashboardWidgets,
  resizeDashboardWidget,
  selectVisibleWidgetsForViewport,
} from '@/modules/insights/layout-reducer';
import {
  compileAggregationPipeline,
  compileFilterGroup,
  postProcessAggregatedRows,
  resolveChartDateWindow,
  resolveComparisonDateWindow,
} from '@/modules/insights/query-compiler';
import { chartDefinitionSchema, type ChartDefinitionInput } from '@/modules/insights/schema';

const TEST_USER_ID = '65f000000000000000000001';

function baseExpenseChart(overrides: Partial<ChartDefinitionInput> = {}): ChartDefinitionInput {
  return {
    name: 'Monthly Spend',
    description: 'Test chart',
    source: 'expenses',
    chartType: 'bar',
    dimensions: ['month'],
    metrics: [
      {
        id: 'spend',
        field: 'amount',
        aggregation: 'sum',
        label: 'Spend',
        axis: 'left',
      },
    ],
    groupBy: null,
    timeGrain: 'month',
    dateRange: { preset: '6m' },
    filters: { logic: 'AND', conditions: [], groups: [] },
    sort: { field: 'month', direction: 'asc' },
    limit: 50,
    comparison: 'none',
    calculatedFields: [],
    options: {
      stacked: false,
      percentStacked: false,
      smooth: false,
      showLabels: false,
      showLegend: true,
      showGrid: true,
      showTotals: false,
      thresholds: [],
      colorScheme: 'aurora',
      numberFormat: 'currency',
    },
    tags: [],
    isFavorite: false,
    ...overrides,
  };
}

describe('Insights Studio — Safe Expression Parser (no eval)', () => {
  it('evaluates arithmetic operator precedence and parentheses accurately', () => {
    const ast = parseFormula('(income - expenses) / income * 100');
    const result = evaluateFormulaAst(ast, { income: 100_000, expenses: 35_000 });
    expect(result).toBeCloseTo(65, 5);
  });

  it('handles division by zero safely without NaN or Infinity', () => {
    const ast = parseFormula('(income - expenses) / income * 100');
    expect(evaluateFormulaAst(ast, { income: 0, expenses: 5000 })).toBe(0);
    const safeDivAst = parseFormula('safe_div(income, expenses, 42)');
    expect(evaluateFormulaAst(safeDivAst, { income: 100, expenses: 0 })).toBe(42);
  });

  it('supports allowed math helpers (abs, min, max, round, floor, ceil)', () => {
    expect(evaluateFormulaAst(parseFormula('abs(-250) + min(10, 5) + max(2, 8)'), {})).toBe(263);
    expect(evaluateFormulaAst(parseFormula('round(3.6) + floor(2.9) + ceil(1.1)'), {})).toBe(8);
  });

  it('rejects unknown identifiers, disallowed functions, and code injection attempts', () => {
    const allowed = new Set(['income', 'expenses']);
    expect(validateFormula('income + unknown_metric', allowed).valid).toBe(false);
    expect(validateFormula('eval(income)', allowed).valid).toBe(false);
    expect(validateFormula('Function("return process")()', allowed).valid).toBe(false);
    expect(validateFormula('income; process.exit(1)', allowed).valid).toBe(false);
    expect(validateFormula('constructor.constructor("return 1")()', allowed).valid).toBe(false);
    expect(validateFormula('', allowed).valid).toBe(false);
  });
});

describe('Insights Studio — QueryCompiler & Security Enforcement', () => {
  it('always injects strict userId and deletedAt: null in the first $match stage', () => {
    const def = baseExpenseChart();
    const dateWindow = resolveChartDateWindow(def.dateRange, new Date('2026-06-15T00:00:00Z'));
    const compiled = compileAggregationPipeline(TEST_USER_ID, def, dateWindow);

    const firstStage = compiled.pipeline[0] as { $match?: Record<string, unknown> };
    expect(String(firstStage.$match?.userId)).toBe(TEST_USER_ID);
    expect(firstStage.$match?.deletedAt).toBeNull();
  });

  it('compiles $unionWith safely for transactions scoping BOTH incomes and expenses by userId', () => {
    const def = baseExpenseChart({
      source: 'transactions',
      metrics: [
        { id: 'income', field: 'income', aggregation: 'sum', label: 'Income', axis: 'left' },
        { id: 'expenses', field: 'expenses', aggregation: 'sum', label: 'Expenses', axis: 'left' },
      ],
    });
    const dateWindow = resolveChartDateWindow(def.dateRange, new Date('2026-06-15T00:00:00Z'));
    const compiled = compileAggregationPipeline(TEST_USER_ID, def, dateWindow);

    const firstMatch = compiled.pipeline[0] as { $match?: Record<string, unknown> };
    expect(String(firstMatch.$match?.userId)).toBe(TEST_USER_ID);
    expect(firstMatch.$match?.deletedAt).toBeNull();

    const unionStage = compiled.pipeline.find((s) => '$unionWith' in s) as {
      $unionWith: { coll: string; pipeline: Array<{ $match?: Record<string, unknown> }> };
    };
    expect(unionStage.$unionWith.coll).toBe('expenses');
    expect(String(unionStage.$unionWith.pipeline[0]?.$match?.userId)).toBe(TEST_USER_ID);
    expect(unionStage.$unionWith.pipeline[0]?.$match?.deletedAt).toBeNull();
  });

  it('blocks raw Mongo operators, $-prefixed fields, dotted paths, and unwhitelisted fields', () => {
    expect(() =>
      compileFilterGroup(
        {
          logic: 'AND',
          conditions: [{ field: '$where', operator: 'eq', value: 'true' }],
          groups: [],
        },
        'expenses',
      ),
    ).toThrow();

    expect(() =>
      compileFilterGroup(
        {
          logic: 'AND',
          conditions: [{ field: 'userId', operator: 'eq', value: 'other' }],
          groups: [],
        },
        'expenses',
      ),
    ).toThrow();

    expect(() =>
      compileFilterGroup(
        {
          logic: 'AND',
          conditions: [
            {
              field: 'merchant',
              operator: 'eq',
              value: { $ne: null } as unknown as string,
            },
          ],
          groups: [],
        },
        'expenses',
      ),
    ).toThrow();
  });

  it('caps $limit to MAX_QUERY_GROUPS + 1 even if a caller passes a larger number', () => {
    const def = baseExpenseChart({ limit: 99_999 });
    const compiled = compileAggregationPipeline(
      TEST_USER_ID,
      def,
      resolveChartDateWindow(def.dateRange),
    );

    const limitStage = compiled.pipeline.find((s) => '$limit' in s) as { $limit: number };
    expect(limitStage.$limit).toBe(INSIGHTS_LIMITS.MAX_QUERY_GROUPS + 1);
  });

  it('computes median, distinct_count, percent_of_total, running_total, growth_pct, and calculated fields', () => {
    const def = baseExpenseChart({
      metrics: [
        { id: 'sum_amt', field: 'amount', aggregation: 'sum', label: 'Sum', axis: 'left' },
        { id: 'med_amt', field: 'amount', aggregation: 'median', label: 'Median', axis: 'left' },
        { id: 'uniq_merch', field: 'merchant_count', aggregation: 'distinct_count', label: 'Merchants', axis: 'left' },
        { id: 'pct_total', field: 'amount', aggregation: 'percent_of_total', label: 'Share %', axis: 'right' },
        { id: 'run_total', field: 'amount', aggregation: 'running_total', label: 'Cumulative', axis: 'left' },
        { id: 'mom_growth', field: 'amount', aggregation: 'growth_pct', label: 'MoM %', axis: 'right' },
      ],
      calculatedFields: [
        {
          id: 'double_sum',
          name: 'double_sum',
          label: 'Double Sum',
          formula: 'sum_amt * 2',
          format: 'currency',
        },
      ],
    });

    const compiled = compileAggregationPipeline(
      TEST_USER_ID,
      def,
      resolveChartDateWindow(def.dateRange),
    );

    const processed = postProcessAggregatedRows({
      rawDocs: [
        {
          _id: { month: '2026-01' },
          sum_amt: 1000,
          med_amt: [100, 500, 300],
          uniq_merch: ['Swiggy', 'Uber'],
          pct_total: 1000,
          run_total: 1000,
          mom_growth: 1000,
        },
        {
          _id: { month: '2026-02' },
          sum_amt: 3000,
          med_amt: [1000, 2000],
          uniq_merch: ['Amazon'],
          pct_total: 3000,
          run_total: 3000,
          mom_growth: 3000,
        },
      ],
      definition: def,
      dimensionDefs: compiled.dimensionDefs,
      groupByDef: compiled.groupByDef,
      metricSpecs: compiled.metricSpecs,
      lookupMaps: {
        category: new Map(),
        account: new Map(),
        group: new Map(),
        holding: new Map(),
      },
    });

    expect(processed.rows).toHaveLength(2);
    expect(processed.rows[0]?.med_amt).toBe(300);
    expect(processed.rows[0]?.uniq_merch).toBe(2);
    expect(processed.rows[0]?.pct_total).toBe(25);
    expect(processed.rows[1]?.pct_total).toBe(75);
    expect(processed.rows[1]?.run_total).toBe(4000);
    expect(processed.rows[1]?.mom_growth).toBe(200);
    expect(processed.rows[1]?.double_sum).toBe(6000);
  });

  it('computes previous_period and previous_year comparison windows accurately', () => {
    const current = resolveChartDateWindow(
      { preset: 'custom', from: '2026-04-01', to: '2026-04-30' },
      new Date('2026-05-01T00:00:00Z'),
    );
    const prevYear = resolveComparisonDateWindow(current, 'previous_year');
    expect(prevYear?.from?.toISOString().slice(0, 10)).toBe('2025-04-01');
    expect(prevYear?.to?.toISOString().slice(0, 10)).toBe('2025-04-30');

    const prevPeriod = resolveComparisonDateWindow(current, 'previous_period');
    expect(prevPeriod?.to?.toISOString().slice(0, 10)).toBe('2026-03-31');
  });
});

describe('Insights Studio — Zod Cross-Field Validation Refinements', () => {
  it('validates all 12 built-in starter templates cleanly against chartDefinitionSchema', () => {
    expect(INSIGHTS_TEMPLATES).toHaveLength(12);
    for (const tpl of INSIGHTS_TEMPLATES) {
      const parsed = chartDefinitionSchema.safeParse(tpl.definition);
      expect(parsed.success).toBe(true);
    }
  });

  it('enforces pie/donut cardinality (1 dimension, 1 metric)', () => {
    const invalidPie = chartDefinitionSchema.safeParse(
      baseExpenseChart({
        chartType: 'pie',
        dimensions: ['category'],
        metrics: [
          { id: 'm1', field: 'amount', aggregation: 'sum', label: 'A', axis: 'left' },
          { id: 'm2', field: 'amount', aggregation: 'avg', label: 'B', axis: 'left' },
        ],
      }),
    );
    expect(invalidPie.success).toBe(false);
  });

  it('enforces scatter (2 metrics) and bubble (3 metrics) cardinality', () => {
    const invalidScatter = chartDefinitionSchema.safeParse(
      baseExpenseChart({ chartType: 'scatter', dimensions: ['category'] }),
    );
    expect(invalidScatter.success).toBe(false);

    const validScatter = chartDefinitionSchema.safeParse(
      baseExpenseChart({
        chartType: 'scatter',
        dimensions: ['category'],
        metrics: [
          { id: 'm1', field: 'amount', aggregation: 'sum', label: 'Sum', axis: 'left' },
          { id: 'm2', field: 'amount', aggregation: 'avg', label: 'Avg', axis: 'left' },
        ],
      }),
    );
    expect(validScatter.success).toBe(true);

    const invalidBubble = chartDefinitionSchema.safeParse(
      baseExpenseChart({
        chartType: 'bubble',
        dimensions: ['category'],
        metrics: [
          { id: 'm1', field: 'amount', aggregation: 'sum', label: 'Sum', axis: 'left' },
          { id: 'm2', field: 'amount', aggregation: 'avg', label: 'Avg', axis: 'left' },
        ],
      }),
    );
    expect(invalidBubble.success).toBe(false);
  });

  it('enforces calendar_heatmap date dimension and heatmap/sankey 2-dimension requirements', () => {
    const badCal = chartDefinitionSchema.safeParse(
      baseExpenseChart({ chartType: 'calendar_heatmap', dimensions: ['category'] }),
    );
    expect(badCal.success).toBe(false);

    const goodCal = chartDefinitionSchema.safeParse(
      baseExpenseChart({ chartType: 'calendar_heatmap', dimensions: ['date'] }),
    );
    expect(goodCal.success).toBe(true);

    const badSankey = chartDefinitionSchema.safeParse(
      baseExpenseChart({ chartType: 'sankey', dimensions: ['category'] }),
    );
    expect(badSankey.success).toBe(false);
  });

  it('rejects unwhitelisted dimensions or metric fields for a source', () => {
    const badDim = chartDefinitionSchema.safeParse(
      baseExpenseChart({ dimensions: ['passwordHash'] }),
    );
    expect(badDim.success).toBe(false);
  });
});

describe('Insights Studio — Dashboard Layout Reducer', () => {
  it('builds default overview widgets, reorders, resizes, adds, and removes deterministically', () => {
    const initial = buildDefaultOverviewWidgets();
    expect(initial.length).toBeGreaterThan(5);

    const firstId = initial[0]!.id;
    const thirdId = initial[2]!.id;
    const reordered = reorderDashboardWidgets(initial, firstId, thirdId);
    expect(reordered[2]?.id).toBe(firstId);
    expect(reordered.map((w) => w.order)).toEqual(reordered.map((_, i) => i));

    const resized = resizeDashboardWidget(reordered, firstId, 8, 5);
    const updatedFirst = resized.find((w) => w.id === firstId);
    expect(updatedFirst?.w).toBe(8);
    expect(updatedFirst?.h).toBe(5);

    const { widgets: withCustom, added } = addWidgetToLayout(resized, {
      kind: 'custom',
      refId: 'chart-123',
      w: 6,
      h: 4,
      titleOverride: null,
      rangeMode: 'inherit',
      refreshSeconds: 60,
    });
    expect(withCustom.some((w) => w.id === added.id)).toBe(true);

    const afterRemove = removeWidgetFromLayout(withCustom, added.id);
    expect(afterRemove.some((w) => w.id === added.id)).toBe(false);
  });

  it('derives mobile/tablet/desktop breakpoints and caps mobile viewports to 12 widgets', () => {
    const widgets = buildDefaultOverviewWidgets();
    const bp = deriveBreakpointLayouts(widgets);
    expect(bp.mobile.every((w) => w.w === 1)).toBe(true);
    expect(bp.tablet.every((w) => w.w === 1 || w.w === 2)).toBe(true);

    const mobileCapped = selectVisibleWidgetsForViewport(widgets, true, false);
    expect(mobileCapped.visible.length).toBeLessThanOrEqual(
      INSIGHTS_LIMITS.MAX_MOBILE_VISIBLE_WIDGETS,
    );
    if (widgets.length > INSIGHTS_LIMITS.MAX_MOBILE_VISIBLE_WIDGETS) {
      expect(mobileCapped.cappedCount).toBe(
        widgets.length - INSIGHTS_LIMITS.MAX_MOBILE_VISIBLE_WIDGETS,
      );
    }

    const mobileExpanded = selectVisibleWidgetsForViewport(widgets, true, true);
    expect(mobileExpanded.cappedCount).toBe(0);
    expect(mobileExpanded.visible.length).toBe(widgets.length);
  });
});

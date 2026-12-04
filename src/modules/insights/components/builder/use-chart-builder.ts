'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CHART_TYPE_REGISTRY,
  DATA_SOURCE_REGISTRY,
  INSIGHTS_TEMPLATES,
  type InsightChartType,
  type InsightsDataSource,
} from '@/constants/insights';
import { chartDefinitionSchema, type ChartDefinitionInput } from '@/modules/insights/schema';

export function buildDefaultChartDefinition(source: InsightsDataSource = 'expenses'): ChartDefinitionInput {
  const cfg = DATA_SOURCE_REGISTRY[source];
  const defaultMetricSpec = cfg.metrics.find((m) => m.key === cfg.defaultMetric) ?? cfg.metrics[0];
  return chartDefinitionSchema.parse({
    name: `${cfg.label} Overview`,
    description: '',
    source,
    chartType: 'bar',
    dimensions: [cfg.defaultDimension],
    metrics: [
      {
        id: defaultMetricSpec.key,
        field: defaultMetricSpec.key,
        aggregation: defaultMetricSpec.allowedAggregations[0] ?? 'sum',
        label: defaultMetricSpec.label,
        axis: 'left',
      },
    ],
    groupBy: null,
    timeGrain: 'month',
    dateRange: { preset: '6m' },
    filters: { logic: 'AND', conditions: [], groups: [] },
    limit: 50,
    comparison: 'none',
    calculatedFields: [],
    options: {
      stacked: false,
      percentStacked: false,
      smooth: true,
      showLabels: false,
      showLegend: true,
      showGrid: true,
      showTotals: true,
      thresholds: [],
      colorScheme: 'aurora',
      numberFormat: defaultMetricSpec.valueType === 'money' ? 'currency' : 'number',
    },
    tags: [],
    isFavorite: false,
  });
}

export function useChartBuilder(initialDefinition?: ChartDefinitionInput) {
  const seed = useMemo(
    () => initialDefinition ?? buildDefaultChartDefinition('expenses'),
    [initialDefinition],
  );

  const [history, setHistory] = useState<ChartDefinitionInput[]>([seed]);
  const [cursor, setCursor] = useState(0);
  const [isDirty, setIsDirty] = useState(false);

  const definition = history[cursor] ?? seed;
  const [debouncedDefinition, setDebouncedDefinition] = useState<ChartDefinitionInput>(definition);

  const validation = useMemo(() => {
    const parsed = chartDefinitionSchema.safeParse(definition);
    if (parsed.success) {
      return { valid: true as const, data: parsed.data, errors: [] as string[] };
    }
    return {
      valid: false as const,
      data: null,
      errors: parsed.error.issues.map((i) => i.message),
    };
  }, [definition]);

  // Debounce live preview queries by 350ms to avoid spamming /api/insights/query
  useEffect(() => {
    if (!validation.valid || !validation.data) return;
    const timer = window.setTimeout(() => {
      setDebouncedDefinition(validation.data);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [validation]);

  const commit = useCallback(
    (updater: (prev: ChartDefinitionInput) => ChartDefinitionInput) => {
      setHistory((prevHistory) => {
        const current = prevHistory[cursor] ?? seed;
        const next = updater(current);
        const sliced = prevHistory.slice(0, cursor + 1).slice(-29);
        return [...sliced, next];
      });
      setCursor((prev) => Math.min(prev + 1, 29));
      setIsDirty(true);
    },
    [cursor, seed],
  );

  const setSource = useCallback(
    (nextSource: InsightsDataSource) => {
      commit((prev) => {
        const fresh = buildDefaultChartDefinition(nextSource);
        return {
          ...fresh,
          name: prev.name || fresh.name,
          chartType: prev.chartType === 'pie' || prev.chartType === 'donut' ? prev.chartType : 'bar',
        };
      });
    },
    [commit],
  );

  const setChartType = useCallback(
    (nextType: InsightChartType) => {
      commit((prev) => {
        const meta = CHART_TYPE_REGISTRY[nextType];
        const sourceCfg = DATA_SOURCE_REGISTRY[prev.source];
        let dims = [...prev.dimensions];
        let metrics = [...prev.metrics];

        // Auto-adjust dimension & metric cardinality to keep transitions frictionless
        if (nextType === 'calendar_heatmap') {
          dims = sourceCfg.dimensions.some((d) => d.key === 'date') ? ['date'] : dims.slice(0, 1);
        } else if (dims.length < meta.minDimensions) {
          for (const d of sourceCfg.dimensions) {
            if (!dims.includes(d.key)) {
              dims.push(d.key);
              if (dims.length >= meta.minDimensions) break;
            }
          }
        } else if (dims.length > meta.maxDimensions) {
          dims = dims.slice(0, meta.maxDimensions);
        }

        if (metrics.length < meta.minMetrics) {
          for (const m of sourceCfg.metrics) {
            if (metrics.length >= meta.minMetrics) break;
            metrics.push({
              id: `${m.key}_${metrics.length + 1}`,
              field: m.key,
              aggregation: m.allowedAggregations[0] ?? 'sum',
              label: m.label,
              axis: nextType === 'combo' && metrics.length > 0 ? 'right' : 'left',
            });
          }
        } else if (metrics.length > meta.maxMetrics) {
          metrics = metrics.slice(0, meta.maxMetrics);
        }

        return {
          ...prev,
          chartType: nextType,
          dimensions: dims,
          metrics,
          groupBy: meta.supportsGroupBy ? prev.groupBy : null,
          options: {
            ...prev.options,
            stacked: meta.supportsStacking ? true : prev.options.stacked,
            percentStacked: nextType === 'stacked_bar_100',
          },
        };
      });
    },
    [commit],
  );

  const applyTemplate = useCallback(
    (templateId: string) => {
      const tpl = INSIGHTS_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      const parsed = chartDefinitionSchema.parse(tpl.definition);
      commit(() => parsed);
    },
    [commit],
  );

  const applyFullDefinition = useCallback(
    (next: ChartDefinitionInput) => {
      commit(() => next);
    },
    [commit],
  );

  const undo = useCallback(() => {
    setCursor((c) => Math.max(0, c - 1));
  }, []);

  const redo = useCallback(() => {
    setCursor((c) => Math.min(history.length - 1, c + 1));
  }, [history.length]);

  const markSaved = useCallback(() => {
    setIsDirty(false);
  }, []);

  const recommendedChartTypes = useMemo<InsightChartType[]>(() => {
    const dimCount = definition.dimensions.length;
    const metricCount = definition.metrics.length + definition.calculatedFields.length;
    const firstDim = DATA_SOURCE_REGISTRY[definition.source].dimensions.find(
      (d) => d.key === definition.dimensions[0],
    );
    const list: InsightChartType[] = [];
    if (firstDim?.timePart) {
      list.push('line', 'area', 'bar', 'combo', 'sparkline');
    } else if (dimCount === 2) {
      list.push('heatmap', 'pivot_table', 'sankey', 'table');
    } else if (metricCount >= 2) {
      list.push('grouped_bar', 'combo', 'stacked_bar', 'scatter', 'radar');
    } else {
      list.push('bar', 'horizontal_bar', 'donut', 'treemap', 'kpi_card');
    }
    return list;
  }, [definition]);

  return {
    definition,
    debouncedDefinition,
    validation,
    isDirty,
    canUndo: cursor > 0,
    canRedo: cursor < history.length - 1,
    recommendedChartTypes,
    commit,
    setSource,
    setChartType,
    applyTemplate,
    applyFullDefinition,
    undo,
    redo,
    markSaved,
  };
}

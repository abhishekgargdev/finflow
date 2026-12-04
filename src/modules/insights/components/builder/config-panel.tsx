'use client';

import { Calculator, Filter, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  CHART_COLOR_SCHEMES,
  CHART_COMPARISON_MODES,
  CHART_DATE_PRESETS,
  CHART_TIME_GRAINS,
  CHART_TYPE_REGISTRY,
  CHART_TYPES,
  DATA_SOURCE_REGISTRY,
  NUMBER_FORMATS,
  type ChartColorScheme,
  type ChartComparisonMode,
  type ChartDatePreset,
  type ChartMetricAggregation,
  type ChartNumberFormat,
  type ChartTimeGrain,
  type FilterOperator,
  type InsightChartType,
} from '@/constants/insights';
import { cn } from '@/lib/utils';
import { validateFormula } from '@/modules/insights/expression-parser';
import type { ChartDefinitionInput, FilterCondition } from '@/modules/insights/schema';

interface ConfigPanelProps {
  definition: ChartDefinitionInput;
  recommendedChartTypes: InsightChartType[];
  onSelectChartType: (type: InsightChartType) => void;
  onCommit: (updater: (prev: ChartDefinitionInput) => ChartDefinitionInput) => void;
}

export function ConfigPanel({
  definition,
  recommendedChartTypes,
  onSelectChartType,
  onCommit,
}: ConfigPanelProps) {
  const [activeTab, setActiveTab] = useState<'data' | 'filters' | 'formulas' | 'style'>('data');
  const [newFormulaName, setNewFormulaName] = useState('');
  const [newFormulaLabel, setNewFormulaLabel] = useState('');
  const [newFormulaExpr, setNewFormulaExpr] = useState('');
  const [newFormulaFormat, setNewFormulaFormat] = useState<ChartNumberFormat>('percent');
  const [tagDraft, setTagDraft] = useState('');

  const sourceCfg = DATA_SOURCE_REGISTRY[definition.source];
  const chartMeta = CHART_TYPE_REGISTRY[definition.chartType];
  const recommendedSet = useMemo(() => new Set(recommendedChartTypes), [recommendedChartTypes]);

  const allowedFormulaIds = useMemo(
    () =>
      new Set([
        ...definition.metrics.map((m) => m.id),
        ...definition.calculatedFields.map((c) => c.name),
      ]),
    [definition.metrics, definition.calculatedFields],
  );

  const formulaCheck = useMemo(() => {
    if (!newFormulaExpr.trim()) return null;
    return validateFormula(newFormulaExpr, allowedFormulaIds);
  }, [newFormulaExpr, allowedFormulaIds]);

  const handleAddCalculatedField = () => {
    const cleanName = newFormulaName.trim().replace(/[^a-zA-Z0-9_]/g, '_');
    if (!cleanName || !formulaCheck?.valid) return;
    onCommit((prev) => ({
      ...prev,
      calculatedFields: [
        ...prev.calculatedFields,
        {
          id: cleanName,
          name: cleanName,
          label: newFormulaLabel.trim() || cleanName,
          formula: newFormulaExpr.trim(),
          format: newFormulaFormat,
        },
      ],
    }));
    setNewFormulaName('');
    setNewFormulaLabel('');
    setNewFormulaExpr('');
  };

  const handleAddFilter = () => {
    const firstFilter = sourceCfg.filters[0];
    if (!firstFilter) return;
    const cond: FilterCondition = {
      field: firstFilter.key,
      operator: firstFilter.allowedOperators[0] ?? 'eq',
      value: firstFilter.enumValues?.[0] ?? '',
    };
    onCommit((prev) => ({
      ...prev,
      filters: {
        ...prev.filters,
        conditions: [...prev.filters.conditions, cond],
      },
    }));
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 space-y-5">
      {/* Chart Identity */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="chart-name" className="block text-xs font-medium text-fg-secondary mb-1">
            Chart Name
          </label>
          <input
            id="chart-name"
            type="text"
            value={definition.name}
            onChange={(e) => onCommit((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="e.g. Monthly Food Spending"
            className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div>
          <label htmlFor="chart-desc" className="block text-xs font-medium text-fg-secondary mb-1">
            Description
          </label>
          <input
            id="chart-desc"
            type="text"
            value={definition.description}
            onChange={(e) => onCommit((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Optional summary shown in library"
            className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      {/* Visual Chart Type Gallery */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-fg">Visualization Type (26 types)</p>
          <span className="text-[11px] text-fg-muted">{chartMeta.description}</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {CHART_TYPES.map((typeKey) => {
            const meta = CHART_TYPE_REGISTRY[typeKey];
            const active = definition.chartType === typeKey;
            const isRec = recommendedSet.has(typeKey);
            return (
              <button
                key={typeKey}
                type="button"
                onClick={() => onSelectChartType(typeKey)}
                className={cn(
                  'rounded-lg px-2 py-2 text-left text-xs border transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent-soft text-accent font-semibold'
                    : isRec
                      ? 'border-accent/35 bg-surface-subtle text-fg hover:border-accent/60'
                      : 'border-line bg-surface-subtle/50 text-fg-secondary hover:text-fg',
                )}
              >
                <div className="truncate">{meta.label}</div>
                {isRec && !active ? (
                  <div className="text-[10px] text-accent">Recommended</div>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Segmented Configuration Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-line">
        {(
          [
            { id: 'data', label: 'Data & Range' },
            { id: 'filters', label: `Filters (${definition.filters.conditions.length})` },
            { id: 'formulas', label: `Formulas (${definition.calculatedFields.length})` },
            { id: 'style', label: 'Styling' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
              activeTab === tab.id ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'data' ? (
        <div className="space-y-4">
          {/* Selected Dimensions */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-fg-secondary">
              Active Dimensions ({definition.dimensions.length}/{chartMeta.maxDimensions})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {definition.dimensions.map((dimKey) => {
                const dimSpec = sourceCfg.dimensions.find((d) => d.key === dimKey);
                return (
                  <span
                    key={dimKey}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-xs text-fg"
                  >
                    {dimSpec?.label ?? dimKey}
                    <button
                      type="button"
                      aria-label={`Remove dimension ${dimKey}`}
                      onClick={() =>
                        onCommit((prev) => ({
                          ...prev,
                          dimensions: prev.dimensions.filter((d) => d !== dimKey),
                        }))
                      }
                      className="text-fg-muted hover:text-loss cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Series Split (groupBy) */}
          {chartMeta.supportsGroupBy ? (
            <div>
              <label htmlFor="chart-groupby" className="block text-xs font-medium text-fg-secondary mb-1">
                Series Split (Optional Group By)
              </label>
              <select
                id="chart-groupby"
                value={definition.groupBy ?? ''}
                onChange={(e) =>
                  onCommit((prev) => ({ ...prev, groupBy: e.target.value || null }))
                }
                className="w-full h-9 rounded-xl border border-line bg-surface-subtle px-3 text-xs text-fg"
              >
                <option value="">None (single series per metric)</option>
                {sourceCfg.dimensions
                  .filter((d) => !definition.dimensions.includes(d.key))
                  .map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
              </select>
            </div>
          ) : null}

          {/* Selected Metrics */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-fg-secondary">Metrics</p>
            <div className="space-y-2">
              {definition.metrics.map((metric, idx) => {
                const spec = sourceCfg.metrics.find((m) => m.key === metric.field) ?? sourceCfg.metrics[0];
                return (
                  <div
                    key={`${metric.id}-${idx}`}
                    className="grid grid-cols-12 gap-2 items-center rounded-xl border border-line bg-surface-subtle/60 p-2"
                  >
                    <input
                      type="text"
                      value={metric.label}
                      onChange={(e) =>
                        onCommit((prev) => ({
                          ...prev,
                          metrics: prev.metrics.map((m, i) =>
                            i === idx ? { ...m, label: e.target.value } : m,
                          ),
                        }))
                      }
                      className="col-span-4 h-8 rounded-lg border border-line bg-surface px-2 text-xs text-fg"
                      aria-label="Metric label"
                    />
                    <select
                      value={metric.aggregation}
                      onChange={(e) =>
                        onCommit((prev) => ({
                          ...prev,
                          metrics: prev.metrics.map((m, i) =>
                            i === idx
                              ? { ...m, aggregation: e.target.value as ChartMetricAggregation }
                              : m,
                          ),
                        }))
                      }
                      className="col-span-4 h-8 rounded-lg border border-line bg-surface px-2 text-xs text-fg"
                      aria-label="Metric aggregation"
                    >
                      {(spec?.allowedAggregations ?? ['sum']).map((agg) => (
                        <option key={agg} value={agg}>
                          {agg.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                    {chartMeta.supportsDualAxis ? (
                      <select
                        value={metric.axis}
                        onChange={(e) =>
                          onCommit((prev) => ({
                            ...prev,
                            metrics: prev.metrics.map((m, i) =>
                              i === idx ? { ...m, axis: e.target.value as 'left' | 'right' } : m,
                            ),
                          }))
                        }
                        className="col-span-3 h-8 rounded-lg border border-line bg-surface px-1.5 text-xs text-fg"
                        aria-label="Axis"
                      >
                        <option value="left">Left Y</option>
                        <option value="right">Right Y</option>
                      </select>
                    ) : (
                      <span className="col-span-3 text-[11px] font-mono text-fg-muted truncate">
                        {metric.id}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={definition.metrics.length <= 1}
                      onClick={() =>
                        onCommit((prev) => ({
                          ...prev,
                          metrics: prev.metrics.filter((_, i) => i !== idx),
                        }))
                      }
                      className="col-span-1 flex justify-center text-fg-muted hover:text-loss disabled:opacity-30 cursor-pointer"
                      aria-label="Remove metric"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Date Range, Grain, Comparison & Limit */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label htmlFor="date-preset" className="block text-[11px] text-fg-muted mb-1">
                Date Range
              </label>
              <select
                id="date-preset"
                value={definition.dateRange.preset}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    dateRange: { ...prev.dateRange, preset: e.target.value as ChartDatePreset },
                  }))
                }
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
              >
                {CHART_DATE_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {p.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="time-grain" className="block text-[11px] text-fg-muted mb-1">
                Time Grain
              </label>
              <select
                id="time-grain"
                value={definition.timeGrain}
                onChange={(e) =>
                  onCommit((prev) => ({ ...prev, timeGrain: e.target.value as ChartTimeGrain }))
                }
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
              >
                {CHART_TIME_GRAINS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comparison-mode" className="block text-[11px] text-fg-muted mb-1">
                Compare
              </label>
              <select
                id="comparison-mode"
                value={definition.comparison}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    comparison: e.target.value as ChartComparisonMode,
                  }))
                }
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
              >
                {CHART_COMPARISON_MODES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="row-limit" className="block text-[11px] text-fg-muted mb-1">
                Max Rows
              </label>
              <input
                id="row-limit"
                type="number"
                min={1}
                max={5000}
                value={definition.limit}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    limit: Math.min(5000, Math.max(1, Number(e.target.value) || 50)),
                  }))
                }
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs font-mono text-fg"
              />
            </div>
          </div>

          {definition.dateRange.preset === 'custom' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={definition.dateRange.from ?? ''}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    dateRange: { ...prev.dateRange, from: e.target.value },
                  }))
                }
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs text-fg"
              />
              <input
                type="date"
                value={definition.dateRange.to ?? ''}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    dateRange: { ...prev.dateRange, to: e.target.value },
                  }))
                }
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs text-fg"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'filters' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <Filter className="h-3.5 w-3.5 text-accent" />
              <span className="text-fg-secondary">Match</span>
              <select
                value={definition.filters.logic}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    filters: { ...prev.filters, logic: e.target.value as 'AND' | 'OR' },
                  }))
                }
                className="h-7 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
              >
                <option value="AND">ALL (AND)</option>
                <option value="OR">ANY (OR)</option>
              </select>
            </div>
            <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={handleAddFilter}>
              Add rule
            </Button>
          </div>

          {definition.filters.conditions.length === 0 ? (
            <p className="text-xs text-fg-muted py-4 text-center">
              No filters applied. All records in the selected period are included.
            </p>
          ) : (
            <div className="space-y-2">
              {definition.filters.conditions.map((cond, idx) => {
                const fSpec =
                  sourceCfg.filters.find((f) => f.key === cond.field) ?? sourceCfg.filters[0];
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={cond.field}
                      onChange={(e) => {
                        const nextSpec = sourceCfg.filters.find((f) => f.key === e.target.value);
                        onCommit((prev) => ({
                          ...prev,
                          filters: {
                            ...prev.filters,
                            conditions: prev.filters.conditions.map((c, i) =>
                              i === idx
                                ? {
                                    field: e.target.value,
                                    operator: nextSpec?.allowedOperators[0] ?? 'eq',
                                    value: '',
                                  }
                                : c,
                            ),
                          },
                        }));
                      }}
                      className="col-span-4 h-8 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
                    >
                      {sourceCfg.filters.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={cond.operator}
                      onChange={(e) =>
                        onCommit((prev) => ({
                          ...prev,
                          filters: {
                            ...prev.filters,
                            conditions: prev.filters.conditions.map((c, i) =>
                              i === idx
                                ? { ...c, operator: e.target.value as FilterOperator }
                                : c,
                            ),
                          },
                        }))
                      }
                      className="col-span-3 h-8 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
                    >
                      {(fSpec?.allowedOperators ?? ['eq']).map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={Array.isArray(cond.value) ? cond.value.join(',') : String(cond.value)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsedValue =
                          cond.operator === 'in' || cond.operator === 'nin'
                            ? raw.split(',').map((s) => s.trim()).filter(Boolean)
                            : fSpec?.valueType === 'number'
                              ? Number(raw) || 0
                              : raw;
                        onCommit((prev) => ({
                          ...prev,
                          filters: {
                            ...prev.filters,
                            conditions: prev.filters.conditions.map((c, i) =>
                              i === idx ? { ...c, value: parsedValue } : c,
                            ),
                          },
                        }));
                      }}
                      placeholder="Value"
                      className="col-span-4 h-8 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onCommit((prev) => ({
                          ...prev,
                          filters: {
                            ...prev.filters,
                            conditions: prev.filters.conditions.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="col-span-1 flex justify-center text-fg-muted hover:text-loss cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'formulas' ? (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs text-fg-secondary">
            <Calculator className="h-3.5 w-3.5 text-accent" />
            <span>
              Available metric IDs:{' '}
              <span className="font-mono text-fg">{Array.from(allowedFormulaIds).join(', ')}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newFormulaName}
              onChange={(e) => setNewFormulaName(e.target.value)}
              placeholder="Field ID (e.g. savings_rate)"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-mono text-fg"
            />
            <input
              type="text"
              value={newFormulaLabel}
              onChange={(e) => setNewFormulaLabel(e.target.value)}
              placeholder="Label (e.g. Savings Rate %)"
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs text-fg"
            />
            <select
              value={newFormulaFormat}
              onChange={(e) => setNewFormulaFormat(e.target.value as ChartNumberFormat)}
              className="h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
            >
              {NUMBER_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFormulaExpr}
              onChange={(e) => setNewFormulaExpr(e.target.value)}
              placeholder="Formula, e.g. (income - expenses) / income * 100"
              className="flex-1 h-9 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs font-mono text-fg"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!newFormulaName.trim() || !formulaCheck?.valid}
              onClick={handleAddCalculatedField}
            >
              Add
            </Button>
          </div>
          {formulaCheck && !formulaCheck.valid ? (
            <p className="text-xs text-loss">{formulaCheck.error}</p>
          ) : null}

          {definition.calculatedFields.map((cf, idx) => (
            <div
              key={cf.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-fg">{cf.label}</p>
                <p className="font-mono text-[11px] text-fg-muted truncate">{cf.formula}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onCommit((prev) => ({
                    ...prev,
                    calculatedFields: prev.calculatedFields.filter((_, i) => i !== idx),
                  }))
                }
                className="text-fg-muted hover:text-loss cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {activeTab === 'style' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="color-scheme" className="block text-[11px] text-fg-muted mb-1">
                Palette
              </label>
              <select
                id="color-scheme"
                value={definition.options.colorScheme}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    options: { ...prev.options, colorScheme: e.target.value as ChartColorScheme },
                  }))
                }
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
              >
                {CHART_COLOR_SCHEMES.map((cs) => (
                  <option key={cs} value={cs}>
                    {cs}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="number-format" className="block text-[11px] text-fg-muted mb-1">
                Number Format
              </label>
              <select
                id="number-format"
                value={definition.options.numberFormat}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    options: { ...prev.options, numberFormat: e.target.value as ChartNumberFormat },
                  }))
                }
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg"
              >
                {NUMBER_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="goal-line" className="block text-[11px] text-fg-muted mb-1">
                Goal Line (minor)
              </label>
              <input
                id="goal-line"
                type="number"
                value={definition.options.goalLine ?? ''}
                onChange={(e) =>
                  onCommit((prev) => ({
                    ...prev,
                    options: {
                      ...prev.options,
                      goalLine: e.target.value === '' ? null : Number(e.target.value),
                    },
                  }))
                }
                placeholder="Optional"
                className="w-full h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs font-mono text-fg"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            {(
              [
                ['smooth', 'Smooth curves'],
                ['showLegend', 'Legend'],
                ['showGrid', 'Gridlines'],
                ['showTotals', 'Totals'],
                ['stacked', 'Stacked'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer text-fg-secondary">
                <input
                  type="checkbox"
                  checked={Boolean(definition.options[key])}
                  onChange={(e) =>
                    onCommit((prev) => ({
                      ...prev,
                      options: { ...prev.options, [key]: e.target.checked },
                    }))
                  }
                  className="rounded border-line accent-accent"
                />
                {label}
              </label>
            ))}
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-fg-secondary flex items-center gap-1">
              <SlidersHorizontal className="h-3 w-3" /> Tags
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && tagDraft.trim()) {
                    e.preventDefault();
                    const next = tagDraft.trim().toLowerCase();
                    if (!definition.tags.includes(next)) {
                      onCommit((prev) => ({ ...prev, tags: [...prev.tags, next] }));
                    }
                    setTagDraft('');
                  }
                }}
                placeholder="Add tag and press Enter"
                className="flex-1 h-8 rounded-lg border border-line bg-surface-subtle px-2.5 text-xs text-fg"
              />
            </div>
            {definition.tags.length > 0 ? (
              <div className="flex flex-wrap gap-2 text-xs text-fg-secondary">
                {definition.tags.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1">
                    #{t}
                    <button
                      type="button"
                      onClick={() =>
                        onCommit((prev) => ({
                          ...prev,
                          tags: prev.tags.filter((x) => x !== t),
                        }))
                      }
                      className="text-fg-muted hover:text-loss cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

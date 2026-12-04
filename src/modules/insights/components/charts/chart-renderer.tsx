'use client';

import { BarChart3, Table as TableIcon } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { CHART_TYPE_REGISTRY } from '@/constants/insights';
import { cn } from '@/lib/utils';
import type { ChartOptionsInput, ChartQueryResultDTO } from '@/modules/insights/schema';
import { CustomSvgChartView } from './custom-svg-views';
import { RechartsChartView } from './recharts-views';
import { InsightTableView, KpiCardView, PivotTableView } from './tabular-kpi-views';

export interface ChartRendererProps {
  result: ChartQueryResultDTO;
  options: ChartOptionsInput;
  compact?: boolean;
  heightClass?: string;
  showTableToggle?: boolean;
  onPointClick?: (dimensionKey: string, value: string, rawValue?: string) => void;
}

/**
 * Single universal chart renderer shared identically across the Builder preview,
 * Insights Library thumbnails, Full-Screen view, Shared links, and Pinned Dashboard widgets.
 * Supports all 26 chart types, interactive legend toggling, reduced-motion, and accessible table fallback.
 */
export function ChartRenderer({
  result,
  options,
  compact = false,
  heightClass = 'h-72',
  showTableToggle = true,
  onPointClick,
}: ChartRendererProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [hiddenSeriesKeys, setHiddenSeriesKeys] = useState<string[]>([]);
  const [forceTable, setForceTable] = useState(false);

  const visibleSeries = useMemo(() => {
    const filtered = result.series.filter((s) => !hiddenSeriesKeys.includes(s.key));
    return filtered.length > 0 ? filtered : result.series;
  }, [result.series, hiddenSeriesKeys]);

  const toggleSeries = (key: string) => {
    setHiddenSeriesKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  if (!result.rows || result.rows.length === 0) {
    return (
      <EmptyState
        illustration="insightsChart"
        illustrationTone="info"
        title="No matching records"
        description="Try widening the date range, clearing a filter, or switching data sources."
        className={compact ? 'py-6' : 'py-10'}
      />
    );
  }

  const meta = CHART_TYPE_REGISTRY[result.chartType];
  const renderTable = forceTable || result.chartType === 'table';

  return (
    <div className="flex flex-col gap-2.5 w-full">
      {!compact && (options.showLegend || showTableToggle) ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {options.showLegend && result.series.length > 1 && !renderTable ? (
            <div className="flex flex-wrap items-center gap-3 text-xs" role="group" aria-label="Chart series legend">
              {result.series.map((s) => {
                const isHidden = hiddenSeriesKeys.includes(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => toggleSeries(s.key)}
                    aria-pressed={!isHidden}
                    className={cn(
                      'inline-flex items-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap',
                      isHidden ? 'opacity-40 line-through' : 'text-fg-secondary hover:text-fg',
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-fg-muted">
              {result.period.label}
              {result.comparison.label ? ` · ${result.comparison.label}` : ''}
              {result.truncated ? ' · Showing top rows' : ''}
            </div>
          )}

          {showTableToggle && result.chartType !== 'table' ? (
            <button
              type="button"
              onClick={() => setForceTable((prev) => !prev)}
              aria-pressed={forceTable}
              className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg transition-colors cursor-pointer whitespace-nowrap"
            >
              <TableIcon className="h-3.5 w-3.5" />
              <span>{forceTable ? 'Chart view' : 'Data table'}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className={cn('w-full min-h-[160px]', heightClass)}>
        {renderTable ? (
          <InsightTableView
            result={result}
            options={options}
            visibleSeries={visibleSeries}
            onPointClick={onPointClick}
          />
        ) : result.chartType === 'pivot_table' ? (
          <PivotTableView
            result={result}
            options={options}
            visibleSeries={visibleSeries}
            onPointClick={onPointClick}
          />
        ) : meta.renderer === 'kpi' ? (
          <KpiCardView
            result={result}
            options={options}
            visibleSeries={visibleSeries}
            onPointClick={onPointClick}
          />
        ) : meta.renderer === 'svg' ? (
          <CustomSvgChartView
            result={result}
            options={options}
            visibleSeries={visibleSeries}
            reducedMotion={prefersReducedMotion}
            onPointClick={onPointClick}
          />
        ) : (
          <RechartsChartView
            result={result}
            options={options}
            visibleSeries={visibleSeries}
            reducedMotion={prefersReducedMotion}
            compact={compact}
            onPointClick={onPointClick}
          />
        )}
      </div>

      {result.disclaimer && !compact ? (
        <p className="text-[11px] text-fg-muted">{result.disclaimer}</p>
      ) : null}
    </div>
  );
}

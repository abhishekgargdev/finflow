'use client';

import dynamic from 'next/dynamic';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckSquare,
  Minus,
  Square,
} from 'lucide-react';
import type { RefObject } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { ReportChartType } from '@/constants/reports';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { ReportKpiDTO, ReportResultDTO, ReportTableColumnDTO } from '../schema';

const ReportChartCanvas = dynamic(() => import('./report-chart-canvas'), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-xl" />,
});

export interface ReportViewerProps {
  report: ReportResultDTO | undefined;
  isLoading: boolean;
  error: Error | null;
  chartType: ReportChartType;
  chartContainerRef: RefObject<HTMLDivElement | null>;
  onRetry: () => void;
  onToggleDeductibleCategory?: (categoryId: string) => void;
  readOnly?: boolean;
}

function renderDelta(kpi: ReportKpiDTO) {
  if (typeof kpi.deltaPercent !== 'number') {
    return kpi.helperText ? (
      <p className="text-xs text-fg-muted mt-1.5 truncate">{kpi.helperText}</p>
    ) : null;
  }

  const isUp = kpi.deltaPercent > 0;
  const isDown = kpi.deltaPercent < 0;
  const toneClass =
    kpi.tone === 'negative'
      ? isUp
        ? 'text-loss'
        : isDown
          ? 'text-gain'
          : 'text-fg-muted'
      : isUp
        ? 'text-gain'
        : isDown
          ? 'text-loss'
          : 'text-fg-muted';

  return (
    <div className={cn('flex items-center gap-1 text-xs mt-1.5 tabular-nums font-medium', toneClass)}>
      {isUp ? (
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : isDown ? (
        <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>
        {isUp ? '+' : ''}
        {kpi.deltaPercent.toFixed(1)}% vs compare
      </span>
    </div>
  );
}

function formatCell(
  value: string | number | boolean | null | undefined,
  col: ReportTableColumnDTO,
  currency: ReportResultDTO['currency'],
) {
  if (value === null || value === undefined) return '—';
  if (col.format === 'money' && typeof value === 'number') {
    return (
      <AmountText
        minorUnits={value}
        currency={currency}
        kind={col.key === 'net' || col.key === 'pnl' || col.key === 'netBalance' || col.key === 'change' ? 'auto' : 'neutral'}
      />
    );
  }
  if (col.format === 'percent' && typeof value === 'number') {
    return <span className="tabular-nums">{value.toFixed(1)}%</span>;
  }
  if (col.format === 'count' && typeof value === 'number') {
    return <span className="tabular-nums">{Math.trunc(value)}</span>;
  }
  return <span>{String(value)}</span>;
}

export function ReportViewer({
  report,
  isLoading,
  error,
  chartType,
  chartContainerRef,
  onRetry,
  onToggleDeductibleCategory,
  readOnly = false,
}: ReportViewerProps) {
  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Could not generate report"
        message={error.message}
        onRetry={onRetry}
      />
    );
  }

  if (!report) {
    return (
      <EmptyState
        illustration="reports"
        illustrationTone="info"
        title="Select a report to view"
        description="Choose any prebuilt financial report or build your own custom view above."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Metadata */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-line">
        <div>
          <h2 className="text-xl font-semibold text-fg tracking-tight">{report.title}</h2>
          <p className="text-xs text-fg-muted mt-1">
            {report.period.label}
            {report.compare.label ? ` · Compared to ${report.compare.label}` : ''}
            {' · '}
            {report.currency}
            {report.period.chunkCount > 1 ? ` · Aggregated in ${report.period.chunkCount} chunks` : ''}
          </p>
        </div>
        <p className="text-xs text-fg-muted tabular-nums">
          Generated {new Date(report.generatedAt).toLocaleDateString()}
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {report.kpis.map((kpi) => (
          <div key={kpi.id} className="rounded-xl border border-line bg-surface p-4">
            <p className="text-xs text-fg-muted font-medium truncate">{kpi.label}</p>
            <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-fg">
              {kpi.unit === 'money' ? (
                <AmountText
                  minorUnits={kpi.valueMinor ?? 0}
                  currency={report.currency}
                  kind={
                    kpi.tone === 'positive'
                      ? 'income'
                      : kpi.tone === 'negative'
                        ? 'expense'
                        : 'neutral'
                  }
                  showSign={false}
                  className="text-2xl font-semibold"
                />
              ) : kpi.unit === 'percent' ? (
                <span>{(kpi.numericValue ?? 0).toFixed(1)}%</span>
              ) : (
                <span>{Math.trunc(kpi.numericValue ?? 0)}</span>
              )}
            </div>
            {renderDelta(kpi)}
          </div>
        ))}
      </div>

      {/* Chart Panel */}
      <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-fg">Visual Trend & Distribution</h3>
            <p className="text-xs text-fg-muted mt-0.5">{report.subtitle}</p>
          </div>
        </div>

        {report.series.length === 0 ? (
          <EmptyState
            illustration="insightsChart"
            illustrationTone="info"
            title="No matching records for this period"
            description="Try widening the date range, clearing filters, or logging transactions in this window."
          />
        ) : (
          <div ref={chartContainerRef} className="w-full overflow-x-auto">
            <ReportChartCanvas report={report} chartType={chartType} height={320} />
          </div>
        )}
      </div>

      {/* Tax Helper Deductible Category Selector */}
      {report.taxBreakdown ? (
        <div className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-fg">
                Tax-Deductible Expense Categories ({report.taxBreakdown.financialYearLabel})
              </h3>
              <p className="text-xs text-fg-muted mt-0.5">
                Flag categories you intend to claim as deductible (e.g., 80C, 80D, HRA, donations) to recalculate your FY net surplus.
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-fg-muted">Flagged Total</p>
              <p className="text-base font-semibold tabular-nums text-accent">
                {formatMoney(report.taxBreakdown.deductibleTotalMinor, { currency: report.currency })}
              </p>
            </div>
          </div>

          {report.taxBreakdown.availableExpenseCategories.length === 0 ? (
            <p className="text-xs text-fg-muted">
              No expense categories recorded during {report.taxBreakdown.financialYearLabel}.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {report.taxBreakdown.availableExpenseCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  disabled={readOnly || !onToggleDeductibleCategory}
                  onClick={() => onToggleDeductibleCategory?.(cat.id)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                    cat.isFlaggedDeductible
                      ? 'border-accent bg-accent/10 text-fg'
                      : 'border-line bg-surface-subtle/50 text-fg-secondary hover:border-line-strong',
                    !readOnly && onToggleDeductibleCategory && 'cursor-pointer',
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {cat.isFlaggedDeductible ? (
                      <CheckSquare className="h-4 w-4 text-accent shrink-0" />
                    ) : (
                      <Square className="h-4 w-4 text-fg-muted shrink-0" />
                    )}
                    <span className="text-xs font-medium truncate">{cat.name}</span>
                  </span>
                  <span className="text-xs tabular-nums font-medium shrink-0">
                    {formatMoney(cat.totalMinor, { currency: report.currency })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Detailed Breakdown Table (desktop table + mobile card list) */}
      <div className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fg">Detailed Breakdown</h3>
          <span className="text-xs text-fg-muted tabular-nums">{report.rows.length} rows</span>
        </div>

        {report.rows.length === 0 ? (
          <div className="p-6 text-center text-xs text-fg-muted">
            No breakdown rows found for the selected filters.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60">
                    {report.columns.map((col) => (
                      <th
                        key={col.key}
                        className={cn(
                          'px-4 py-2.5 text-xs font-medium text-fg-muted whitespace-nowrap',
                          col.align === 'right' && 'text-right',
                        )}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {report.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-surface-subtle/40 transition-colors">
                      {report.columns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'px-4 py-2.5 text-xs text-fg whitespace-nowrap',
                            col.align === 'right' && 'text-right',
                          )}
                        >
                          {formatCell(row[col.key], col, report.currency)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-line/60">
              {report.rows.map((row, rIdx) => (
                <div key={rIdx} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-fg">
                      {String(row[report.columns[0]?.key ?? ''] ?? '—')}
                    </span>
                    {report.columns[1] ? (
                      <span className="text-sm font-semibold">
                        {formatCell(row[report.columns[1].key], report.columns[1], report.currency)}
                      </span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1">
                    {report.columns.slice(2).map((col) => (
                      <div key={col.key} className="flex items-center justify-between text-xs">
                        <span className="text-fg-muted">{col.label}</span>
                        <span>{formatCell(row[col.key], col, report.currency)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Disclaimer */}
      <p className="text-xs text-fg-muted leading-relaxed">{report.disclaimer}</p>
    </div>
  );
}

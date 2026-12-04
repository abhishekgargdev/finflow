'use client';

import { ArrowDownRight, ArrowUpRight, ArrowUpDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/utils';
import type { ChartOptionsInput, ChartQueryResultDTO, QuerySeriesMeta } from '@/modules/insights/schema';
import { formatChartMetricValue } from './formatters';

interface TabularKpiProps {
  result: ChartQueryResultDTO;
  options: ChartOptionsInput;
  visibleSeries: QuerySeriesMeta[];
  onPointClick?: (dimensionKey: string, value: string, rawValue?: string) => void;
}

export function KpiCardView({ result, options, visibleSeries }: TabularKpiProps) {
  const primary = visibleSeries[0] ?? result.series[0];
  const secondary = visibleSeries[1];
  const value = primary ? result.totals[primary.key] ?? 0 : 0;
  const delta = primary ? result.comparison.deltasPct[primary.key] ?? null : null;
  const format = primary?.format ?? options.numberFormat;

  const sparkData = result.rows.slice(-16).map((row, idx) => ({
    idx,
    v: primary ? Number(row[primary.key] ?? 0) : 0,
  }));

  const goalPct =
    typeof options.goalLine === 'number' && options.goalLine > 0
      ? Math.min(100, Math.round((value / options.goalLine) * 100))
      : null;

  return (
    <div className="h-full flex flex-col justify-between gap-4 py-1">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-fg-muted">{primary?.label ?? 'Metric'}</p>
        <p className="text-3xl font-bold tracking-tight font-mono tabular-nums text-fg">
          {formatChartMetricValue(value, format, result.currency)}
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {typeof delta === 'number' ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium font-mono tabular-nums',
                delta >= 0 ? 'text-gain' : 'text-loss',
              )}
            >
              {delta >= 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              {delta >= 0 ? '+' : ''}
              {delta.toFixed(1)}% {result.comparison.label ?? 'vs previous'}
            </span>
          ) : (
            <span className="text-fg-muted">{result.period.label}</span>
          )}
          {secondary ? (
            <span className="text-fg-secondary font-mono tabular-nums">
              {secondary.label}:{' '}
              {formatChartMetricValue(
                result.totals[secondary.key] ?? 0,
                secondary.format,
                result.currency,
                true,
              )}
            </span>
          ) : null}
        </div>
      </div>

      {goalPct !== null ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Goal Progress</span>
            <span className="font-mono tabular-nums">{goalPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>
      ) : null}

      {sparkData.length > 1 ? (
        <div className="h-16 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
              <defs>
                <linearGradient id="kpiSparkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={primary?.color ?? '#38BDF8'} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={primary?.color ?? '#38BDF8'} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke={primary?.color ?? '#38BDF8'}
                strokeWidth={2}
                fill="url(#kpiSparkGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </div>
  );
}

export function InsightTableView({ result, options, visibleSeries, onPointClick }: TabularKpiProps) {
  const [sortCol, setSortCol] = useState<string>(visibleSeries[0]?.key ?? result.dimensions[0]?.key ?? '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const primaryDim = result.dimensions[0]?.key;

  const sortedRows = useMemo(() => {
    if (!sortCol) return result.rows;
    return [...result.rows].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''));
    });
  }, [result.rows, sortCol, sortDir]);

  const toggleSort = (colKey: string) => {
    if (sortCol === colKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colKey);
      setSortDir('desc');
    }
  };

  return (
    <div className="h-full overflow-auto rounded-xl border border-line">
      <table className="w-full text-left border-collapse text-xs">
        <thead className="sticky top-0 bg-surface-subtle/95 backdrop-blur-sm border-b border-line">
          <tr>
            {result.dimensions.map((d) => (
              <th key={d.key} className="px-3 py-2.5 font-semibold text-fg-secondary whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort(d.key)}
                  className="inline-flex items-center gap-1 hover:text-fg cursor-pointer"
                >
                  {d.label}
                  <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
            ))}
            {visibleSeries.map((s) => (
              <th key={s.key} className="px-3 py-2.5 text-right font-semibold text-fg-secondary whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort(s.key)}
                  className="inline-flex items-center gap-1 hover:text-fg cursor-pointer ml-auto"
                >
                  {s.label}
                  <ArrowUpDown className="h-3 w-3 opacity-60" />
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sortedRows.slice(0, 200).map((row, idx) => (
            <tr
              key={idx}
              onClick={() =>
                primaryDim &&
                onPointClick?.(
                  primaryDim,
                  String(row[primaryDim] ?? ''),
                  String(row[`__raw_${primaryDim}`] ?? row[primaryDim] ?? ''),
                )
              }
              className={cn(
                'hover:bg-surface-subtle/70 transition-colors',
                onPointClick && 'cursor-pointer',
              )}
            >
              {result.dimensions.map((d) => (
                <td key={d.key} className="px-3 py-2 text-fg whitespace-nowrap">
                  {String(row[d.key] ?? '—')}
                </td>
              ))}
              {visibleSeries.map((s) => (
                <td
                  key={s.key}
                  className="px-3 py-2 text-right font-mono tabular-nums text-fg whitespace-nowrap"
                >
                  {formatChartMetricValue(Number(row[s.key] ?? 0), s.format, result.currency)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {options.showTotals ? (
          <tfoot className="sticky bottom-0 bg-surface-subtle/95 border-t border-line font-semibold">
            <tr>
              {result.dimensions.map((d, idx) => (
                <td key={d.key} className="px-3 py-2 text-fg">
                  {idx === 0 ? 'Total' : ''}
                </td>
              ))}
              {visibleSeries.map((s) => (
                <td key={s.key} className="px-3 py-2 text-right font-mono tabular-nums text-fg">
                  {formatChartMetricValue(result.totals[s.key] ?? 0, s.format, result.currency)}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function PivotTableView({ result, visibleSeries, onPointClick }: TabularKpiProps) {
  const rowDim = result.dimensions[0]?.key ?? 'row';
  const colDim = result.dimensions[1]?.key ?? 'col';
  const metric = visibleSeries[0] ?? result.series[0];
  const metricKey = metric?.key ?? 'value';
  const format = metric?.format ?? 'currency';

  const { rowKeys, colKeys, matrix, rowTotals, colTotals, grandTotal } = useMemo(() => {
    const rSet = new Set<string>();
    const cSet = new Set<string>();
    const map = new Map<string, number>();
    const rTot = new Map<string, number>();
    const cTot = new Map<string, number>();
    let gTot = 0;

    for (const r of result.rows) {
      const rk = String(r[rowDim] ?? 'Other');
      const ck = String(r[colDim] ?? 'Other');
      const val = Number(r[metricKey] ?? 0);
      rSet.add(rk);
      cSet.add(ck);
      map.set(`${rk}::${ck}`, (map.get(`${rk}::${ck}`) ?? 0) + val);
      rTot.set(rk, (rTot.get(rk) ?? 0) + val);
      cTot.set(ck, (cTot.get(ck) ?? 0) + val);
      gTot += val;
    }

    return {
      rowKeys: Array.from(rSet).slice(0, 50),
      colKeys: Array.from(cSet).slice(0, 14),
      matrix: map,
      rowTotals: rTot,
      colTotals: cTot,
      grandTotal: gTot,
    };
  }, [result.rows, rowDim, colDim, metricKey]);

  return (
    <div className="h-full overflow-auto rounded-xl border border-line">
      <table className="w-full text-left border-collapse text-xs">
        <thead className="sticky top-0 bg-surface-subtle/95 border-b border-line">
          <tr>
            <th className="px-3 py-2.5 font-semibold text-fg-secondary whitespace-nowrap">
              {result.dimensions[0]?.label ?? 'Row'} \ {result.dimensions[1]?.label ?? 'Column'}
            </th>
            {colKeys.map((ck) => (
              <th key={ck} className="px-3 py-2.5 text-right font-semibold text-fg-secondary whitespace-nowrap">
                {ck}
              </th>
            ))}
            <th className="px-3 py-2.5 text-right font-semibold text-fg whitespace-nowrap">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rowKeys.map((rk) => (
            <tr
              key={rk}
              onClick={() => onPointClick?.(rowDim, rk)}
              className="hover:bg-surface-subtle/70 cursor-pointer"
            >
              <td className="px-3 py-2 font-medium text-fg whitespace-nowrap">{rk}</td>
              {colKeys.map((ck) => {
                const v = matrix.get(`${rk}::${ck}`) ?? 0;
                return (
                  <td key={ck} className="px-3 py-2 text-right font-mono tabular-nums text-fg-secondary whitespace-nowrap">
                    {v === 0 ? '—' : formatChartMetricValue(v, format, result.currency, true)}
                  </td>
                );
              })}
              <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-fg whitespace-nowrap">
                {formatChartMetricValue(rowTotals.get(rk) ?? 0, format, result.currency, true)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0 bg-surface-subtle/95 border-t border-line font-semibold">
          <tr>
            <td className="px-3 py-2 text-fg">Total</td>
            {colKeys.map((ck) => (
              <td key={ck} className="px-3 py-2 text-right font-mono tabular-nums text-fg whitespace-nowrap">
                {formatChartMetricValue(colTotals.get(ck) ?? 0, format, result.currency, true)}
              </td>
            ))}
            <td className="px-3 py-2 text-right font-mono tabular-nums text-accent whitespace-nowrap">
              {formatChartMetricValue(grandTotal, format, result.currency, true)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

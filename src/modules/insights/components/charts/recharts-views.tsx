'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { CHART_COLOR_PALETTES } from '@/constants/insights';
import type {
  ChartOptionsInput,
  ChartQueryResultDTO,
  QuerySeriesMeta,
} from '@/modules/insights/schema';
import { formatChartMetricValue } from './formatters';

export interface ChartViewProps {
  result: ChartQueryResultDTO;
  options: ChartOptionsInput;
  visibleSeries: QuerySeriesMeta[];
  reducedMotion: boolean;
  compact?: boolean;
  onPointClick?: (dimensionKey: string, value: string, rawValue?: string) => void;
}

function CustomTooltipContent({
  active,
  payload,
  label,
  result,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; dataKey?: string }>;
  label?: string;
  result: ChartQueryResultDTO;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const seriesMap = new Map(result.series.map((s) => [s.key, s]));

  return (
    <div className="rounded-xl border border-line bg-surface/95 px-3 py-2.5 text-xs shadow-lg backdrop-blur-md">
      {label ? <p className="mb-1.5 font-semibold text-fg">{label}</p> : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const meta = entry.dataKey ? seriesMap.get(String(entry.dataKey)) : undefined;
          const formatted = formatChartMetricValue(
            Number(entry.value ?? 0),
            meta?.format ?? 'currency',
            result.currency,
          );
          return (
            <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-fg-secondary">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? meta?.color ?? '#38BDF8' }}
                />
                {entry.name ?? meta?.label}
              </span>
              <span className="font-mono font-medium text-fg tabular-nums">{formatted}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RechartsChartView({
  result,
  options,
  visibleSeries,
  reducedMotion,
  compact = false,
  onPointClick,
}: ChartViewProps) {
  const dimKey = result.dimensions[0]?.key ?? 'label';
  const palette = CHART_COLOR_PALETTES[options.colorScheme] ?? CHART_COLOR_PALETTES.aurora;
  const animate = !reducedMotion;
  const primarySeries = visibleSeries[0] ?? result.series[0];
  const hasRightAxis = visibleSeries.some((s) => s.axis === 'right');

  const toSafeText = (value: unknown): string =>
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

  const handleRowClick = (row: Record<string, unknown> | undefined) => {
    if (!onPointClick || !row) return;
    const val = toSafeText(row[dimKey]);
    const rawCandidate = row[`__raw_${dimKey}`];
    const rawVal =
      rawCandidate !== undefined && rawCandidate !== null ? toSafeText(rawCandidate) : val;
    if (val) onPointClick(dimKey, val, rawVal);
  };

  // Normalize rows for 100% stacked bar
  const chartRows =
    result.chartType === 'stacked_bar_100'
      ? result.rows.map((row) => {
          const rowSum = visibleSeries.reduce(
            (acc, s) => acc + Math.abs(Number(row[s.key] ?? 0)),
            0,
          );
          const next: Record<string, string | number | null> = { ...row };
          for (const s of visibleSeries) {
            next[s.key] =
              rowSum > 0 ? Math.round((Math.abs(Number(row[s.key] ?? 0)) / rowSum) * 1000) / 10 : 0;
          }
          return next;
        })
      : result.rows;

  const yTickFmt = (val: number) =>
    result.chartType === 'stacked_bar_100'
      ? `${val}%`
      : formatChartMetricValue(
          val,
          primarySeries?.format ?? options.numberFormat,
          result.currency,
          true,
        );

  const axisTick = { fill: 'var(--color-fg-muted)', fontSize: compact ? 10 : 11 };

  const handleStateClick = (state: { activeTooltipIndex?: number | string | null } | undefined) => {
    const idx = Number(state?.activeTooltipIndex);
    if (Number.isInteger(idx) && idx >= 0 && chartRows[idx]) {
      handleRowClick(chartRows[idx]);
    }
  };

  switch (result.chartType) {
    case 'sparkline':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartRows} margin={{ top: 6, right: 6, left: 6, bottom: 6 }}>
            <defs>
              <linearGradient id="insightSparkFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={primarySeries?.color ?? palette[0]}
                  stopOpacity={0.35}
                />
                <stop
                  offset="95%"
                  stopColor={primarySeries?.color ?? palette[0]}
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {primarySeries ? (
              <Area
                type="monotone"
                dataKey={primarySeries.key}
                name={primarySeries.label}
                stroke={primarySeries.color}
                strokeWidth={2}
                fill="url(#insightSparkFill)"
                isAnimationActive={animate}
              />
            ) : null}
          </AreaChart>
        </ResponsiveContainer>
      );

    case 'line':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartRows}
            margin={{ top: 10, right: hasRightAxis ? 16 : 12, left: 4, bottom: 4 }}
            onClick={(state) => handleStateClick(state)}
          >
            {options.showGrid ? (
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
            ) : null}
            <XAxis dataKey={dimKey} tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis
              yAxisId="left"
              tickFormatter={yTickFmt}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={compact ? 48 : 64}
            />
            {hasRightAxis ? (
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={axisTick}
                axisLine={false}
                tickLine={false}
                width={48}
              />
            ) : null}
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {typeof options.goalLine === 'number' ? (
              <ReferenceLine
                yAxisId="left"
                y={options.goalLine}
                stroke="#F59E0B"
                strokeDasharray="4 4"
                label="Goal"
              />
            ) : null}
            {visibleSeries.map((s) => (
              <Line
                key={s.key}
                yAxisId={s.axis}
                type={options.smooth ? 'monotone' : 'linear'}
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2.25}
                dot={{ r: compact ? 2 : 3 }}
                activeDot={{ r: 5 }}
                isAnimationActive={animate}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      );

    case 'area':
    case 'stacked_area':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartRows}
            margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
            onClick={(state) => handleStateClick(state)}
          >
            <defs>
              {visibleSeries.map((s, idx) => (
                <linearGradient key={s.key} id={`insightArea-${idx}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={s.color} stopOpacity={0.42} />
                  <stop offset="95%" stopColor={s.color} stopOpacity={0.04} />
                </linearGradient>
              ))}
            </defs>
            {options.showGrid ? (
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
            ) : null}
            <XAxis dataKey={dimKey} tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis
              tickFormatter={yTickFmt}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={compact ? 48 : 64}
            />
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {typeof options.goalLine === 'number' ? (
              <ReferenceLine y={options.goalLine} stroke="#F59E0B" strokeDasharray="4 4" />
            ) : null}
            {visibleSeries.map((s, idx) => (
              <Area
                key={s.key}
                type={options.smooth ? 'monotone' : 'linear'}
                dataKey={s.key}
                name={s.label}
                stackId={
                  result.chartType === 'stacked_area' || options.stacked ? 'stack' : undefined
                }
                stroke={s.color}
                strokeWidth={2}
                fill={`url(#insightArea-${idx})`}
                isAnimationActive={animate}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      );

    case 'horizontal_bar':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartRows}
            layout="vertical"
            margin={{ top: 6, right: 20, left: 8, bottom: 6 }}
            onClick={(state) => handleStateClick(state)}
          >
            {options.showGrid ? (
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" horizontal={false} />
            ) : null}
            <XAxis
              type="number"
              tickFormatter={yTickFmt}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey={dimKey}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={compact ? 80 : 112}
            />
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {visibleSeries.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={s.color}
                radius={[0, 6, 6, 0]}
                isAnimationActive={animate}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      );

    case 'combo':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartRows}
            margin={{ top: 10, right: hasRightAxis ? 16 : 12, left: 4, bottom: 4 }}
            onClick={(state) => handleStateClick(state)}
          >
            {options.showGrid ? (
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
            ) : null}
            <XAxis dataKey={dimKey} tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis
              yAxisId="left"
              tickFormatter={yTickFmt}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={compact ? 48 : 64}
            />
            {hasRightAxis ? (
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={axisTick}
                axisLine={false}
                tickLine={false}
                width={48}
              />
            ) : null}
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {visibleSeries.map((s, idx) =>
              idx === 0 ? (
                <Bar
                  key={s.key}
                  yAxisId={s.axis}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={animate}
                />
              ) : (
                <Line
                  key={s.key}
                  yAxisId={s.axis}
                  type={options.smooth ? 'monotone' : 'linear'}
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2.25}
                  dot={{ r: 3 }}
                  isAnimationActive={animate}
                />
              ),
            )}
          </ComposedChart>
        </ResponsiveContainer>
      );

    case 'pie':
    case 'donut': {
      const key = primarySeries?.key ?? 'value';
      const pieData = chartRows.map((row, idx) => ({
        name: String(row[dimKey] ?? `Item ${idx + 1}`),
        value: Math.abs(Number(row[key] ?? 0)),
        raw: row[`__raw_${dimKey}`] ? String(row[`__raw_${dimKey}`]) : String(row[dimKey] ?? ''),
        fill: palette[idx % palette.length],
      }));
      return (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<CustomTooltipContent result={result} />} />
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={result.chartType === 'donut' ? '56%' : 0}
              outerRadius={compact ? '78%' : '82%'}
              paddingAngle={result.chartType === 'donut' ? 2 : 0}
              isAnimationActive={animate}
              onClick={(entry) => {
                const pieEntry = entry as { name?: string; raw?: unknown } | undefined;
                if (onPointClick && pieEntry?.name) {
                  const rawLabel = toSafeText(pieEntry.raw) || pieEntry.name;
                  onPointClick(dimKey, pieEntry.name, rawLabel);
                }
              }}
            >
              {pieData.map((item, idx) => (
                <Cell key={`${item.name}-${idx}`} fill={item.fill} className="cursor-pointer" />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      );
    }

    case 'radar':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={chartRows.slice(0, 10)} cx="50%" cy="50%" outerRadius="74%">
            <PolarGrid stroke="var(--color-line)" />
            <PolarAngleAxis dataKey={dimKey} tick={axisTick} />
            <PolarRadiusAxis tick={axisTick} />
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {visibleSeries.map((s) => (
              <Radar
                key={s.key}
                name={s.label}
                dataKey={s.key}
                stroke={s.color}
                fill={s.color}
                fillOpacity={0.25}
                isAnimationActive={animate}
              />
            ))}
          </RadarChart>
        </ResponsiveContainer>
      );

    case 'scatter':
    case 'bubble': {
      const xSeries = visibleSeries[0];
      const ySeries = visibleSeries[1] ?? visibleSeries[0];
      const zSeries = visibleSeries[2];
      const scatterPoints = chartRows.map((row) => ({
        name: String(row[dimKey] ?? ''),
        x: Number(row[xSeries?.key ?? ''] ?? 0),
        y: Number(row[ySeries?.key ?? ''] ?? 0),
        z: zSeries ? Math.max(10, Math.abs(Number(row[zSeries.key] ?? 10))) : 80,
      }));
      return (
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 16, left: 8, bottom: 8 }}>
            {options.showGrid ? (
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" />
            ) : null}
            <XAxis type="number" dataKey="x" name={xSeries?.label ?? 'X'} tick={axisTick} />
            <YAxis type="number" dataKey="y" name={ySeries?.label ?? 'Y'} tick={axisTick} />
            {result.chartType === 'bubble' ? (
              <ZAxis type="number" dataKey="z" range={[60, 500]} />
            ) : null}
            <Tooltip cursor={{ strokeDasharray: '3 3' }} />
            <Scatter
              name={result.dimensions[0]?.label ?? 'Points'}
              data={scatterPoints}
              fill={xSeries?.color ?? palette[0]}
              isAnimationActive={animate}
            />
          </ScatterChart>
        </ResponsiveContainer>
      );
    }

    case 'treemap': {
      const key = primarySeries?.key ?? 'value';
      const treeData = chartRows
        .map((row, idx) => ({
          name: String(row[dimKey] ?? `Item ${idx + 1}`),
          size: Math.max(1, Math.abs(Number(row[key] ?? 0))),
          fill: palette[idx % palette.length],
        }))
        .filter((d) => d.size > 0);
      return (
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={treeData}
            dataKey="size"
            nameKey="name"
            stroke="var(--color-surface)"
            fill={palette[0]}
            isAnimationActive={animate}
          >
            <Tooltip content={<CustomTooltipContent result={result} />} />
          </Treemap>
        </ResponsiveContainer>
      );
    }

    case 'radial_progress': {
      const key = primarySeries?.key ?? 'value';
      const radialData = chartRows.slice(0, 6).map((row, idx) => ({
        name: String(row[dimKey] ?? primarySeries?.label ?? 'Progress'),
        value: Math.max(0, Number(row[key] ?? 0)),
        fill: palette[idx % palette.length],
      }));
      return (
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="26%"
            outerRadius="90%"
            barSize={compact ? 10 : 14}
            data={radialData}
            startAngle={180}
            endAngle={0}
          >
            <Tooltip content={<CustomTooltipContent result={result} />} />
            <RadialBar dataKey="value" background cornerRadius={6} isAnimationActive={animate} />
          </RadialBarChart>
        </ResponsiveContainer>
      );
    }

    case 'bar':
    case 'grouped_bar':
    case 'stacked_bar':
    case 'stacked_bar_100':
    default: {
      const isStacked =
        result.chartType === 'stacked_bar' ||
        result.chartType === 'stacked_bar_100' ||
        options.stacked;
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartRows}
            margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
            onClick={(state) => handleStateClick(state)}
          >
            {options.showGrid ? (
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
            ) : null}
            <XAxis dataKey={dimKey} tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis
              tickFormatter={yTickFmt}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={compact ? 48 : 64}
            />
            <Tooltip content={<CustomTooltipContent result={result} />} />
            {typeof options.goalLine === 'number' ? (
              <ReferenceLine y={options.goalLine} stroke="#F59E0B" strokeDasharray="4 4" />
            ) : null}
            {visibleSeries.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                stackId={isStacked ? 'stack' : undefined}
                fill={s.color}
                radius={isStacked ? [2, 2, 0, 0] : [6, 6, 0, 0]}
                isAnimationActive={animate}
                className="cursor-pointer"
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      );
    }
  }
}

'use client';

import { motion } from 'motion/react';
import { CHART_COLOR_PALETTES } from '@/constants/insights';
import type { ChartOptionsInput, ChartQueryResultDTO, QuerySeriesMeta } from '@/modules/insights/schema';
import { formatChartMetricValue } from './formatters';

interface CustomSvgChartProps {
  result: ChartQueryResultDTO;
  options: ChartOptionsInput;
  visibleSeries: QuerySeriesMeta[];
  reducedMotion: boolean;
  onPointClick?: (dimensionKey: string, value: string, rawValue?: string) => void;
}

/**
 * Custom responsive SVG visualizations for specialized analytical types:
 * Funnel, Waterfall, Gauge, Matrix Heatmap, Calendar Heatmap, and Sankey Flow.
 */
export function CustomSvgChartView({
  result,
  options,
  visibleSeries,
  reducedMotion,
  onPointClick,
}: CustomSvgChartProps) {
  const palette = CHART_COLOR_PALETTES[options.colorScheme] ?? CHART_COLOR_PALETTES.aurora;
  const primarySeries = visibleSeries[0] ?? result.series[0];
  const metricKey = primarySeries?.key ?? 'value';
  const format = primarySeries?.format ?? options.numberFormat;
  const dim1 = result.dimensions[0]?.key ?? 'label';
  const dim2 = result.dimensions[1]?.key;

  if (result.chartType === 'funnel') {
    const items = result.rows
      .slice(0, 8)
      .map((r, idx) => ({
        label: String(r[dim1] ?? `Stage ${idx + 1}`),
        raw: String(r[`__raw_${dim1}`] ?? r[dim1] ?? ''),
        value: Math.abs(Number(r[metricKey] ?? 0)),
        color: palette[idx % palette.length],
      }))
      .sort((a, b) => b.value - a.value);
    const maxVal = Math.max(1, items[0]?.value ?? 1);
    const rowH = 38;
    const height = Math.max(180, items.length * (rowH + 8) + 16);

    return (
      <svg viewBox={`0 0 600 ${height}`} className="w-full h-full" role="img" aria-label="Funnel chart">
        {items.map((item, idx) => {
          const widthPct = Math.max(0.18, item.value / maxVal);
          const nextPct =
            idx < items.length - 1 ? Math.max(0.15, items[idx + 1].value / maxVal) : widthPct * 0.85;
          const topW = widthPct * 420;
          const botW = nextPct * 420;
          const x1 = 300 - topW / 2;
          const x2 = 300 + topW / 2;
          const x3 = 300 + botW / 2;
          const x4 = 300 - botW / 2;
          const y1 = 8 + idx * (rowH + 8);
          const y2 = y1 + rowH;
          const share = Math.round((item.value / maxVal) * 100);

          return (
            <motion.g
              key={item.label}
              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04, duration: 0.25 }}
              className="cursor-pointer"
              onClick={() => onPointClick?.(dim1, item.label, item.raw)}
            >
              <polygon
                points={`${x1},${y1} ${x2},${y1} ${x3},${y2} ${x4},${y2}`}
                fill={item.color}
                fillOpacity={0.85}
              />
              <text x={300} y={y1 + 17} textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="600">
                {item.label.slice(0, 24)}
              </text>
              <text x={300} y={y1 + 31} textAnchor="middle" fill="#E2E8F0" fontSize="10" fontFamily="monospace">
                {formatChartMetricValue(item.value, format, result.currency, true)} ({share}%)
              </text>
            </motion.g>
          );
        })}
      </svg>
    );
  }

  if (result.chartType === 'waterfall') {
    const rawItems = result.rows.slice(0, 12).map((r, idx) => ({
      label: String(r[dim1] ?? `Step ${idx + 1}`),
      raw: String(r[`__raw_${dim1}`] ?? r[dim1] ?? ''),
      delta: Number(r[metricKey] ?? 0),
    }));
    const accumulated = rawItems.reduce<{
      running: number;
      steps: Array<{ label: string; raw: string; delta: number; start: number; end: number; isTotal: boolean }>;
    }>(
      (acc, it) => {
        const start = acc.running;
        const end = start + it.delta;
        return {
          running: end,
          steps: [...acc.steps, { ...it, start, end, isTotal: false }],
        };
      },
      { running: 0, steps: [] },
    );
    const steps = [
      ...accumulated.steps,
      {
        label: 'Total',
        raw: 'Total',
        delta: accumulated.running,
        start: 0,
        end: accumulated.running,
        isTotal: true,
      },
    ];

    const allPoints = steps.flatMap((s) => [s.start, s.end, 0]);
    const minVal = Math.min(...allPoints);
    const maxVal = Math.max(...allPoints, 1);
    const span = Math.max(1, maxVal - minVal);
    const plotTop = 20;
    const plotBottom = 220;
    const plotH = plotBottom - plotTop;
    const yPos = (v: number) => plotTop + ((maxVal - v) / span) * plotH;
    const colW = 540 / Math.max(1, steps.length);

    return (
      <svg viewBox="0 0 600 265" className="w-full h-full" role="img" aria-label="Waterfall chart">
        <line x1="36" y1={yPos(0)} x2="576" y2={yPos(0)} stroke="var(--color-line)" strokeDasharray="3 3" />
        {steps.map((step, idx) => {
          const y1 = yPos(Math.max(step.start, step.end));
          const y2 = yPos(Math.min(step.start, step.end));
          const h = Math.max(3, y2 - y1);
          const x = 38 + idx * colW + colW * 0.16;
          const w = Math.max(12, colW * 0.68);
          const fill = step.isTotal ? '#38BDF8' : step.delta >= 0 ? '#22C55E' : '#FB7185';
          return (
            <g
              key={`${step.label}-${idx}`}
              className="cursor-pointer"
              onClick={() => !step.isTotal && onPointClick?.(dim1, step.label, step.raw)}
            >
              <rect x={x} y={y1} width={w} height={h} rx={4} fill={fill} fillOpacity={0.88} />
              <text
                x={x + w / 2}
                y={y1 - 5}
                textAnchor="middle"
                fill="var(--color-fg-secondary)"
                fontSize="9"
                fontFamily="monospace"
              >
                {formatChartMetricValue(step.delta, format, result.currency, true)}
              </text>
              <text
                x={x + w / 2}
                y={245}
                textAnchor="middle"
                fill="var(--color-fg-muted)"
                fontSize="9.5"
              >
                {step.label.slice(0, 9)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  if (result.chartType === 'gauge') {
    const current = result.totals[metricKey] ?? Number(result.rows[0]?.[metricKey] ?? 0);
    const target =
      typeof options.goalLine === 'number' && options.goalLine > 0
        ? options.goalLine
        : result.series[1]
          ? Math.max(1, result.totals[result.series[1].key] ?? 100)
          : format === 'percent'
            ? 100
            : Math.max(1, current * 1.25);
    const ratio = Math.min(1, Math.max(0, current / target));
    const radius = 92;
    const circumference = Math.PI * radius;
    const strokeOffset = circumference * (1 - ratio);
    const toneColor = ratio >= 0.9 ? '#22C55E' : ratio >= 0.5 ? '#38BDF8' : '#F59E0B';

    return (
      <svg viewBox="0 0 320 200" className="w-full h-full max-h-64 mx-auto" role="img" aria-label="Gauge chart">
        <path
          d="M 68 150 A 92 92 0 0 1 252 150"
          fill="none"
          stroke="var(--color-line)"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <motion.path
          d="M 68 150 A 92 92 0 0 1 252 150"
          fill="none"
          stroke={toneColor}
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reducedMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: strokeOffset }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
        />
        <text x="160" y="132" textAnchor="middle" fill="var(--color-fg)" fontSize="22" fontWeight="700" fontFamily="monospace">
          {formatChartMetricValue(current, format, result.currency, true)}
        </text>
        <text x="160" y="154" textAnchor="middle" fill="var(--color-fg-muted)" fontSize="11">
          {Math.round(ratio * 100)}% of {formatChartMetricValue(target, format, result.currency, true)}
        </text>
      </svg>
    );
  }

  if (result.chartType === 'heatmap' && dim2) {
    const xKeys = Array.from(new Set(result.rows.map((r) => String(r[dim2] ?? '')))).slice(0, 24);
    const yKeys = Array.from(new Set(result.rows.map((r) => String(r[dim1] ?? '')))).slice(0, 12);
    const lookup = new Map<string, number>();
    let maxVal = 1;
    for (const row of result.rows) {
      const k = `${String(row[dim1] ?? '')}::${String(row[dim2] ?? '')}`;
      const val = Math.abs(Number(row[metricKey] ?? 0));
      lookup.set(k, (lookup.get(k) ?? 0) + val);
      if (val > maxVal) maxVal = val;
    }

    const cellW = Math.max(16, Math.floor(480 / Math.max(1, xKeys.length)));
    const cellH = Math.max(18, Math.floor(190 / Math.max(1, yKeys.length)));
    const svgW = 92 + xKeys.length * cellW + 12;
    const svgH = 34 + yKeys.length * cellH + 24;

    return (
      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-full" role="img" aria-label="Matrix heatmap">
        {xKeys.map((xk, xi) => (
          <text
            key={xk}
            x={92 + xi * cellW + cellW / 2}
            y={20}
            textAnchor="middle"
            fill="var(--color-fg-muted)"
            fontSize="8.5"
          >
            {xk.slice(0, 5)}
          </text>
        ))}
        {yKeys.map((yk, yi) => (
          <g key={yk}>
            <text x={84} y={34 + yi * cellH + cellH / 2 + 3} textAnchor="end" fill="var(--color-fg-secondary)" fontSize="9.5">
              {yk.slice(0, 11)}
            </text>
            {xKeys.map((xk, xi) => {
              const val = lookup.get(`${yk}::${xk}`) ?? 0;
              const intensity = val > 0 ? 0.16 + 0.84 * (val / maxVal) : 0.06;
              return (
                <rect
                  key={`${yk}-${xk}`}
                  x={92 + xi * cellW + 1.5}
                  y={30 + yi * cellH + 1.5}
                  width={Math.max(4, cellW - 3)}
                  height={Math.max(4, cellH - 3)}
                  rx={3}
                  fill={val > 0 ? palette[0] : 'var(--color-fg-muted)'}
                  fillOpacity={intensity}
                  className="cursor-pointer"
                  onClick={() => onPointClick?.(dim1, yk)}
                >
                  <title>{`${yk} · ${xk}: ${formatChartMetricValue(val, format, result.currency)}`}</title>
                </rect>
              );
            })}
          </g>
        ))}
      </svg>
    );
  }

  if (result.chartType === 'calendar_heatmap') {
    const items = result.rows.slice(-91).map((r) => ({
      date: String(r[dim1] ?? ''),
      value: Math.abs(Number(r[metricKey] ?? 0)),
    }));
    const maxVal = Math.max(1, ...items.map((i) => i.value));
    const cols = 13;
    const cell = 18;
    const gap = 4;

    return (
      <svg
        viewBox={`0 0 ${cols * (cell + gap) + 20} ${7 * (cell + gap) + 28}`}
        className="w-full h-full max-h-64 mx-auto"
        role="img"
        aria-label="Calendar heatmap"
      >
        {items.map((item, idx) => {
          const col = Math.floor(idx / 7);
          const row = idx % 7;
          const intensity = item.value > 0 ? 0.2 + 0.8 * (item.value / maxVal) : 0.08;
          return (
            <rect
              key={`${item.date}-${idx}`}
              x={10 + col * (cell + gap)}
              y={12 + row * (cell + gap)}
              width={cell}
              height={cell}
              rx={4}
              fill={item.value > 0 ? palette[0] : 'var(--color-fg-muted)'}
              fillOpacity={intensity}
              className="cursor-pointer"
              onClick={() => onPointClick?.(dim1, item.date)}
            >
              <title>{`${item.date}: ${formatChartMetricValue(item.value, format, result.currency)}`}</title>
            </rect>
          );
        })}
      </svg>
    );
  }

  // Sankey Flow (dim1 -> dim2 weighted by primary metric)
  const links = result.rows
    .slice(0, 18)
    .map((r) => ({
      source: String(r[dim1] ?? 'Source'),
      target: String(dim2 ? r[dim2] ?? 'Target' : 'Total'),
      value: Math.max(1, Math.abs(Number(r[metricKey] ?? 0))),
    }))
    .filter((l) => l.value > 0);

  const leftTotals = new Map<string, number>();
  const rightTotals = new Map<string, number>();
  for (const link of links) {
    leftTotals.set(link.source, (leftTotals.get(link.source) ?? 0) + link.value);
    rightTotals.set(link.target, (rightTotals.get(link.target) ?? 0) + link.value);
  }

  const grandTotal = Math.max(
    1,
    Array.from(leftTotals.values()).reduce((a, b) => a + b, 0),
  );
  const canvasH = 260;
  const usableH = 216;

  let leftY = 20;
  const leftNodes = Array.from(leftTotals.entries()).map(([name, total], idx) => {
    const h = Math.max(12, (total / grandTotal) * usableH);
    const node = { name, total, y: leftY, h, color: palette[idx % palette.length], offset: 0 };
    leftY += h + 6;
    return node;
  });

  let rightY = 20;
  const rightNodes = Array.from(rightTotals.entries()).map(([name, total], idx) => {
    const h = Math.max(10, (total / grandTotal) * usableH);
    const node = { name, total, y: rightY, h, color: palette[(idx + 2) % palette.length], offset: 0 };
    rightY += h + 5;
    return node;
  });

  const leftMap = new Map(leftNodes.map((n) => [n.name, n]));
  const rightMap = new Map(rightNodes.map((n) => [n.name, n]));

  return (
    <svg viewBox={`0 0 640 ${Math.max(canvasH, leftY + 12, rightY + 12)}`} className="w-full h-full" role="img" aria-label="Sankey flow diagram">
      {links.map((link, idx) => {
        const s = leftMap.get(link.source);
        const t = rightMap.get(link.target);
        if (!s || !t) return null;
        const thickness = Math.max(3, (link.value / grandTotal) * usableH * 0.85);
        const sy = s.y + s.offset + thickness / 2;
        const ty = t.y + t.offset + thickness / 2;
        s.offset += thickness;
        t.offset += thickness;
        const d = `M 146 ${sy} C 290 ${sy}, 350 ${ty}, 494 ${ty}`;
        return (
          <path
            key={`${link.source}-${link.target}-${idx}`}
            d={d}
            fill="none"
            stroke={s.color}
            strokeOpacity={0.38}
            strokeWidth={thickness}
            className="cursor-pointer hover:stroke-opacity-70 transition-all"
            onClick={() => onPointClick?.(dim2 ?? dim1, link.target)}
          >
            <title>{`${link.source} → ${link.target}: ${formatChartMetricValue(link.value, format, result.currency)}`}</title>
          </path>
        );
      })}
      {leftNodes.map((node) => (
        <g key={`l-${node.name}`}>
          <rect x={132} y={node.y} width={14} height={node.h} rx={3} fill={node.color} />
          <text x={124} y={node.y + node.h / 2 + 4} textAnchor="end" fill="var(--color-fg)" fontSize="10.5">
            {node.name.slice(0, 16)}
          </text>
        </g>
      ))}
      {rightNodes.map((node) => (
        <g key={`r-${node.name}`} className="cursor-pointer" onClick={() => onPointClick?.(dim2 ?? dim1, node.name)}>
          <rect x={494} y={node.y} width={14} height={node.h} rx={3} fill={node.color} />
          <text x={516} y={node.y + node.h / 2 + 4} textAnchor="start" fill="var(--color-fg)" fontSize="10.5">
            {node.name.slice(0, 16)}
          </text>
        </g>
      ))}
    </svg>
  );
}

'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CurrencyCode } from '@/constants/currencies';
import type { ReportChartType } from '@/constants/reports';
import { formatMoney, fromMinor } from '@/lib/money';
import type { ReportResultDTO } from '../schema';

const CHART_PALETTE = [
  '#38BDF8',
  '#34D399',
  '#818CF8',
  '#F59E0B',
  '#FB7185',
  '#2DD4BF',
  '#A78BFA',
  '#F97316',
] as const;

export interface ReportChartCanvasProps {
  report: ReportResultDTO;
  chartType: ReportChartType;
  height?: number;
}

/**
 * Serializes the rendered Recharts SVG inside a container element into a PNG data URL
 * so @react-pdf/renderer can embed the active chart directly in exported PDFs.
 */
export async function captureChartContainerPng(
  container: HTMLElement | null,
): Promise<string | undefined> {
  if (!container || typeof window === 'undefined') return undefined;
  const svg = container.querySelector('svg.recharts-surface') ?? container.querySelector('svg');
  if (!svg) return undefined;

  try {
    const rect = svg.getBoundingClientRect();
    const width = Math.max(480, Math.round(rect.width || 720));
    const height = Math.max(220, Math.round(rect.height || 300));
    const cloned = svg.cloneNode(true) as SVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('width', String(width));
    cloned.setAttribute('height', String(height));

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(cloned);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Chart image decode failed'));
        image.src = url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/png');
      return dataUrl.startsWith('data:image/png;base64,') ? dataUrl : undefined;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return undefined;
  }
}

function formatAxisMoney(value: number, currency: CurrencyCode, isCount: boolean): string {
  if (isCount) return String(Math.round(value));
  return formatMoney(Math.round(value * 100), { currency, compact: true, hideDecimals: true });
}

export default function ReportChartCanvas({
  report,
  chartType,
  height = 320,
}: ReportChartCanvasProps) {
  const isCountMetric = report.metric === 'count' && report.reportType === 'custom';
  const hasSecondary = report.series.some((pt) => typeof pt.secondaryMinor === 'number');
  const hasNet = report.series.some((pt) => typeof pt.netMinor === 'number');
  const hasCompare = report.series.some((pt) => typeof pt.compareMinor === 'number');

  const chartData = report.series.slice(0, 36).map((pt) => ({
    label: pt.label,
    primary: isCountMetric ? pt.count : fromMinor(pt.primaryMinor, report.currency),
    secondary:
      typeof pt.secondaryMinor === 'number'
        ? fromMinor(pt.secondaryMinor, report.currency)
        : undefined,
    net: typeof pt.netMinor === 'number' ? fromMinor(pt.netMinor, report.currency) : undefined,
    compare:
      typeof pt.compareMinor === 'number'
        ? fromMinor(pt.compareMinor, report.currency)
        : undefined,
  }));

  const formatTooltip = (value: unknown): string => {
    const num = typeof value === 'number' ? value : Number(value ?? 0);
    if (isCountMetric) return `${Math.round(num)} txns`;
    return formatMoney(Math.round(num * 100), { currency: report.currency });
  };

  if (chartType === 'pie') {
    const pieData = chartData.filter((d) => Math.abs(d.primary) > 0).slice(0, 10);
    return (
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="primary"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius="54%"
              outerRadius="82%"
              paddingAngle={2}
              isAnimationActive
            >
              {pieData.map((entry, idx) => (
                <Cell
                  key={entry.label}
                  fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  stroke="transparent"
                />
              ))}
            </Pie>
            <Tooltip
              formatter={formatTooltip}
              contentStyle={{
                backgroundColor: 'var(--color-surface-elevated)',
                borderColor: 'var(--color-line)',
                borderRadius: 12,
                fontSize: 12,
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const commonAxis = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
      <XAxis
        dataKey="label"
        tick={{ fill: 'var(--color-fg-muted)', fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />
      <YAxis
        tickFormatter={(v: number) => formatAxisMoney(v, report.currency, isCountMetric)}
        tick={{ fill: 'var(--color-fg-muted)', fontSize: 11 }}
        axisLine={false}
        tickLine={false}
        width={64}
      />
      <Tooltip
        formatter={formatTooltip}
        contentStyle={{
          backgroundColor: 'var(--color-surface-elevated)',
          borderColor: 'var(--color-line)',
          borderRadius: 12,
          fontSize: 12,
        }}
      />
      <Legend wrapperStyle={{ fontSize: 12 }} />
    </>
  );

  if (chartType === 'line') {
    return (
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
            {commonAxis}
            <Line
              type="monotone"
              dataKey="primary"
              name={report.seriesLabels.primary}
              stroke="#38BDF8"
              strokeWidth={2.5}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
            {hasSecondary ? (
              <Line
                type="monotone"
                dataKey="secondary"
                name={report.seriesLabels.secondary ?? 'Secondary'}
                stroke="#FB7185"
                strokeWidth={2.2}
                dot={{ r: 2.5 }}
              />
            ) : null}
            {hasCompare ? (
              <Line
                type="monotone"
                dataKey="compare"
                name={report.seriesLabels.compare ?? 'Previous'}
                stroke="#94A3B8"
                strokeDasharray="5 4"
                strokeWidth={2}
                dot={false}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === 'area') {
    return (
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id="reportPrimaryGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="reportSecondaryGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#FB7185" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#FB7185" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {commonAxis}
            <Area
              type="monotone"
              dataKey="primary"
              name={report.seriesLabels.primary}
              stroke="#38BDF8"
              strokeWidth={2.2}
              fill="url(#reportPrimaryGrad)"
            />
            {hasSecondary ? (
              <Area
                type="monotone"
                dataKey="secondary"
                name={report.seriesLabels.secondary ?? 'Secondary'}
                stroke="#FB7185"
                strokeWidth={2}
                fill="url(#reportSecondaryGrad)"
              />
            ) : null}
            {hasCompare ? (
              <Line
                type="monotone"
                dataKey="compare"
                name={report.seriesLabels.compare ?? 'Previous'}
                stroke="#94A3B8"
                strokeDasharray="5 4"
                strokeWidth={1.8}
                dot={false}
              />
            ) : null}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === 'composed') {
    return (
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
            {commonAxis}
            <Bar
              dataKey="primary"
              name={report.seriesLabels.primary}
              fill="#34D399"
              radius={[6, 6, 0, 0]}
              maxBarSize={28}
            />
            {hasSecondary ? (
              <Bar
                dataKey="secondary"
                name={report.seriesLabels.secondary ?? 'Expenses'}
                fill="#FB7185"
                radius={[6, 6, 0, 0]}
                maxBarSize={28}
              />
            ) : null}
            {hasNet ? (
              <Line
                type="monotone"
                dataKey="net"
                name={report.seriesLabels.net ?? 'Net'}
                stroke="#38BDF8"
                strokeWidth={2.4}
                dot={{ r: 3 }}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
          {commonAxis}
          <Bar
            dataKey="primary"
            name={report.seriesLabels.primary}
            fill="#38BDF8"
            radius={[6, 6, 0, 0]}
            maxBarSize={32}
          />
          {hasSecondary ? (
            <Bar
              dataKey="secondary"
              name={report.seriesLabels.secondary ?? 'Secondary'}
              fill="#FB7185"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
            />
          ) : null}
          {hasCompare ? (
            <Bar
              dataKey="compare"
              name={report.seriesLabels.compare ?? 'Previous'}
              fill="#94A3B8"
              radius={[6, 6, 0, 0]}
              maxBarSize={24}
            />
          ) : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

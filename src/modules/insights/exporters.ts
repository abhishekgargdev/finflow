import { APP_CONFIG } from '@/constants/app';
import { formatMoney } from '@/lib/money';
import {
  buildReportFilename,
  renderReportCsvString,
  renderReportExcelBuffer,
  renderReportPdfBuffer,
} from '@/modules/reports/exporters';
import type { ReportResultDTO, ReportTableColumnDTO } from '@/modules/reports/schema';
import type { ChartDefinitionDTO, ChartQueryResultDTO } from './schema';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Adapts a ChartQueryResultDTO into the shared ReportResultDTO shape so PDF, Excel,
 * and CSV exports reuse FinFlow's existing hardened report exporters without duplication.
 */
export function adaptChartResultToReport(
  chart: Pick<ChartDefinitionDTO, 'name' | 'description'>,
  result: ChartQueryResultDTO,
): ReportResultDTO {
  const columns: ReportTableColumnDTO[] = [
    ...result.dimensions.map((d) => ({
      key: d.key,
      label: d.label,
      format: 'text' as const,
      align: 'left' as const,
    })),
    ...result.series.map((s) => ({
      key: s.key,
      label: s.label,
      format:
        s.valueType === 'money'
          ? ('money' as const)
          : s.valueType === 'percent'
            ? ('percent' as const)
            : ('count' as const),
      align: 'right' as const,
    })),
  ];

  const primarySeries = result.series[0];
  const secondarySeries = result.series[1];
  const primaryDim = result.dimensions[0]?.key ?? 'label';

  const kpis = result.series.slice(0, 4).map((s) => ({
    id: s.key,
    label: s.label,
    unit:
      s.valueType === 'money'
        ? ('money' as const)
        : s.valueType === 'percent'
          ? ('percent' as const)
          : ('count' as const),
    valueMinor: s.valueType === 'money' ? Math.round(result.totals[s.key] ?? 0) : undefined,
    numericValue: s.valueType !== 'money' ? (result.totals[s.key] ?? 0) : undefined,
    deltaPercent: result.comparison.deltasPct[s.key] ?? null,
    helperText: result.comparison.label ?? undefined,
  }));

  const series = result.rows.slice(0, 24).map((row, idx) => {
    const primaryMinor = primarySeries ? Math.round(Number(row[primarySeries.key] ?? 0)) : 0;
    return {
      key: String(row[primaryDim] ?? `row-${idx}`),
      label: String(row[primaryDim] ?? `Row ${idx + 1}`),
      primaryMinor,
      count: 1,
      averageMinor: primaryMinor,
      ...(secondarySeries
        ? { secondaryMinor: Math.round(Number(row[secondarySeries.key] ?? 0)) }
        : {}),
    };
  });

  return {
    reportType: 'custom',
    title: chart.name,
    subtitle: chart.description || `${APP_CONFIG.NAME} Insights Studio`,
    currency: result.currency,
    generatedAt: new Date().toISOString(),
    period: {
      from: result.period.from ?? '',
      to: result.period.to ?? '',
      label: result.period.label,
      preset: 'custom',
      chunkCount: 1,
    },
    compare: {
      mode: result.comparison.mode === 'none' ? 'none' : result.comparison.mode,
      from: null,
      to: null,
      label: result.comparison.label,
    },
    chartType: 'bar',
    groupBy: 'category',
    metric: 'sum',
    dataSource: 'expenses',
    kpis,
    series,
    seriesLabels: {
      primary: primarySeries?.label ?? 'Value',
      secondary: secondarySeries?.label,
    },
    columns,
    rows: result.rows.map((row) => {
      const clean: Record<string, string | number | boolean | null> = {};
      for (const col of columns) {
        clean[col.key] = row[col.key] ?? null;
      }
      return clean;
    }),
    filterOptions: { accounts: [], categories: [], tags: [] },
    cached: false,
    disclaimer:
      result.disclaimer ?? 'Generated from your FinFlow workspace records via Insights Studio.',
  };
}

/**
 * Generates a standalone dark-themed crisp SVG chart snapshot on the server for
 * direct SVG download or embedding without headless browser overhead.
 */
export function renderChartSvgSnapshot(title: string, result: ChartQueryResultDTO): string {
  const width = 900;
  const height = 460;
  const padLeft = 72;
  const padRight = 32;
  const padTop = 72;
  const padBottom = 64;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const primarySeries = result.series[0];
  const dimKey = result.dimensions[0]?.key;
  const points = result.rows.slice(0, 18);

  const values = points.map((row) => (primarySeries ? Number(row[primarySeries.key] ?? 0) : 0));
  const maxVal = Math.max(1, ...values.map((v) => Math.abs(v)));
  const barColor = primarySeries?.color ?? '#38BDF8';

  const barsSvg = points
    .map((row, idx) => {
      const val = values[idx] ?? 0;
      const step = plotW / Math.max(1, points.length);
      const barW = Math.max(10, Math.min(44, step * 0.6));
      const barH = Math.max(3, Math.round((Math.abs(val) / maxVal) * plotH));
      const x = Math.round(padLeft + idx * step + (step - barW) / 2);
      const y = Math.round(padTop + plotH - barH);
      const label = escapeXml(String(dimKey ? (row[dimKey] ?? '') : idx + 1).slice(0, 12));
      const formattedVal =
        primarySeries?.valueType === 'money'
          ? escapeXml(formatMoney(Math.round(val), { currency: result.currency, compact: true }))
          : escapeXml(String(val));

      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="${barColor}" fill-opacity="0.9" />
        <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="#CBD5E1" font-size="10" font-family="system-ui, sans-serif">${formattedVal}</text>
        <text x="${x + barW / 2}" y="${padTop + plotH + 20}" text-anchor="middle" fill="#94A3B8" font-size="10" font-family="system-ui, sans-serif">${label}</text>
      `;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" rx="16" fill="#0B1220" />
  <text x="32" y="38" fill="#F8FAFC" font-size="18" font-weight="600" font-family="system-ui, sans-serif">${escapeXml(title)}</text>
  <text x="32" y="56" fill="#94A3B8" font-size="11" font-family="system-ui, sans-serif">${escapeXml(APP_CONFIG.NAME)} Insights Studio · ${escapeXml(result.period.label)} · ${escapeXml(result.currency)}</text>
  <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="#1E293B" stroke-width="1" />
  <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotH}" stroke="#1E293B" stroke-width="1" />
  ${barsSvg || `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="#94A3B8" font-size="13" font-family="system-ui, sans-serif">No data for selected period</text>`}
</svg>`;
}

export async function exportInsightChartPayload(params: {
  chart: Pick<ChartDefinitionDTO, 'name' | 'description'>;
  result: ChartQueryResultDTO;
  format: 'svg' | 'pdf' | 'csv' | 'xlsx';
}): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const { chart, result, format } = params;
  const adapted = adaptChartResultToReport(chart, result);

  if (format === 'svg') {
    const svg = renderChartSvgSnapshot(chart.name, result);
    const filename = buildReportFilename(chart.name, 'csv').replace(/\.csv$/, '.svg');
    return {
      buffer: Buffer.from(svg, 'utf-8'),
      contentType: 'image/svg+xml; charset=utf-8',
      filename,
    };
  }

  if (format === 'csv') {
    const csv = renderReportCsvString(adapted);
    return {
      buffer: Buffer.from(csv, 'utf-8'),
      contentType: 'text/csv; charset=utf-8',
      filename: buildReportFilename(chart.name, 'csv'),
    };
  }

  if (format === 'xlsx') {
    const buffer = await renderReportExcelBuffer(adapted);
    return {
      buffer,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: buildReportFilename(chart.name, 'xlsx'),
    };
  }

  const buffer = await renderReportPdfBuffer(adapted);
  return {
    buffer,
    contentType: 'application/pdf',
    filename: buildReportFilename(chart.name, 'pdf'),
  };
}

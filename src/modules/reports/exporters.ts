import React from 'react';
import {
  Document,
  Image as PdfImage,
  Page,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
  renderToBuffer,
} from '@react-pdf/renderer';
import ExcelJS from 'exceljs';
import type { CurrencyCode } from '@/constants/currencies';
import { APP_CONFIG } from '@/constants/app';
import { formatMoney, fromMinor } from '@/lib/money';
import { escapeCsvField, sanitizeSpreadsheetCell } from './calculations';
import type { ReportResultDTO, ReportTableColumnDTO } from './schema';

const pdfStyles = StyleSheet.create({
  page: {
    paddingTop: 34,
    paddingBottom: 46,
    paddingHorizontal: 32,
    fontFamily: 'Helvetica',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 9,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: '#1E293B',
  },
  brandBadge: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 8,
    color: '#64748B',
    marginTop: 2,
  },
  titleBlock: {
    alignItems: 'flex-end',
    maxWidth: '65%',
  },
  reportTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'right',
  },
  metaLine: {
    fontSize: 8,
    color: '#475569',
    marginTop: 3,
    textAlign: 'right',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    padding: 9,
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiLabel: {
    fontSize: 7.5,
    color: '#64748B',
    marginBottom: 4,
  },
  kpiValue: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  kpiDelta: {
    fontSize: 7,
    color: '#475569',
    marginTop: 3,
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 6,
    marginTop: 6,
  },
  chartContainer: {
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    marginBottom: 14,
  },
  chartImage: {
    width: '100%',
    height: 170,
    objectFit: 'contain',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#0F172A',
    color: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
  },
  tableRowAlt: {
    backgroundColor: '#F8FAFC',
  },
  thCell: {
    flex: 1,
    fontSize: 7.5,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  tdCell: {
    flex: 1,
    fontSize: 8,
    color: '#1E293B',
  },
  rightText: {
    textAlign: 'right',
  },
  disclaimer: {
    marginTop: 14,
    padding: 8,
    borderRadius: 4,
    backgroundColor: '#F1F5F9',
    fontSize: 7.5,
    color: '#475569',
    lineHeight: 1.4,
  },
  footer: {
    position: 'absolute',
    bottom: 18,
    left: 32,
    right: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: '#64748B',
    borderTopWidth: 0.5,
    borderTopColor: '#CBD5E1',
    paddingTop: 6,
  },
});

function formatCellValue(
  value: string | number | boolean | null | undefined,
  col: ReportTableColumnDTO,
  currency: CurrencyCode,
): string {
  if (value === null || value === undefined) return '—';
  if (col.format === 'money' && typeof value === 'number') {
    return formatMoney(value, { currency });
  }
  if (col.format === 'percent' && typeof value === 'number') {
    return `${value.toFixed(1)}%`;
  }
  if (col.format === 'count' && typeof value === 'number') {
    return String(Math.trunc(value));
  }
  return String(value);
}

/**
 * Renders a crisp vector bar chart directly inside @react-pdf/renderer so scheduled
 * cron PDFs and server-only exports always contain visual charts without a headless browser.
 */
function VectorPdfBarChart({ report }: { report: ReportResultDTO }) {
  const points = report.series.slice(0, 12);
  if (points.length === 0) return null;

  const maxVal = Math.max(
    1,
    ...points.map((pt) => Math.max(Math.abs(pt.primaryMinor), Math.abs(pt.secondaryMinor ?? 0))),
  );
  const svgWidth = 500;
  const svgHeight = 135;
  const plotHeight = 100;
  const step = svgWidth / points.length;
  const hasSecondary = points.some((pt) => typeof pt.secondaryMinor === 'number');

  return React.createElement(
    View,
    { style: pdfStyles.chartContainer },
    React.createElement(
      Svg,
      { width: svgWidth, height: svgHeight, viewBox: `0 0 ${svgWidth} ${svgHeight}` },
      ...points.flatMap((pt, idx) => {
        const primaryH = Math.max(2, Math.round((Math.abs(pt.primaryMinor) / maxVal) * plotHeight));
        const barW = hasSecondary ? Math.max(6, Math.min(14, step * 0.34)) : Math.max(8, Math.min(24, step * 0.55));
        const baseX = idx * step + (step - (hasSecondary ? barW * 2 + 3 : barW)) / 2;

        const elements = [
          React.createElement(Rect, {
            key: `p-${idx}`,
            x: baseX,
            y: plotHeight - primaryH + 8,
            width: barW,
            height: primaryH,
            fill: '#2563EB',
            rx: 2,
          }),
        ];

        if (hasSecondary) {
          const secH = Math.max(
            2,
            Math.round((Math.abs(pt.secondaryMinor ?? 0) / maxVal) * plotHeight),
          );
          elements.push(
            React.createElement(Rect, {
              key: `s-${idx}`,
              x: baseX + barW + 3,
              y: plotHeight - secH + 8,
              width: barW,
              height: secH,
              fill: '#EF4444',
              rx: 2,
            }),
          );
        }

        return elements;
      }),
    ),
    React.createElement(
      View,
      { style: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 } },
      ...points.map((pt, idx) =>
        React.createElement(
          Text,
          {
            key: `lbl-${idx}`,
            style: { fontSize: 6.5, color: '#64748B', width: `${100 / points.length}%`, textAlign: 'center' },
          },
          pt.label.slice(0, 10),
        ),
      ),
    ),
  );
}

/**
 * Generates a branded FinFlow PDF buffer using @react-pdf/renderer with optional
 * client-captured PNG chart image (or server vector SVG fallback) and dynamic page numbers.
 */
export async function renderReportPdfBuffer(
  report: ReportResultDTO,
  chartImageDataUrl?: string,
): Promise<Buffer> {
  const generatedLabel = new Date(report.generatedAt).toISOString().slice(0, 10);

  const docElement = React.createElement(
    Document,
    {
      title: `${APP_CONFIG.NAME} — ${report.title}`,
      author: APP_CONFIG.NAME,
      subject: report.subtitle,
    },
    React.createElement(
      Page,
      { size: 'A4', style: pdfStyles.page },
      // Branded Header
      React.createElement(
        View,
        { style: pdfStyles.header, fixed: true },
        React.createElement(
          View,
          null,
          React.createElement(Text, { style: pdfStyles.brandBadge }, APP_CONFIG.NAME),
          React.createElement(Text, { style: pdfStyles.brandSub }, 'Personal Finance Analytics Statement'),
        ),
        React.createElement(
          View,
          { style: pdfStyles.titleBlock },
          React.createElement(Text, { style: pdfStyles.reportTitle }, report.title),
          React.createElement(
            Text,
            { style: pdfStyles.metaLine },
            `Period: ${report.period.label} · Currency: ${report.currency}`,
          ),
          report.compare.label
            ? React.createElement(
                Text,
                { style: pdfStyles.metaLine },
                `Comparison: ${report.compare.label}`,
              )
            : null,
        ),
      ),
      // KPI Cards
      React.createElement(
        View,
        { style: pdfStyles.kpiRow },
        ...report.kpis.slice(0, 4).map((kpi) => {
          const val =
            kpi.unit === 'money'
              ? formatMoney(kpi.valueMinor ?? 0, { currency: report.currency })
              : kpi.unit === 'percent'
                ? `${(kpi.numericValue ?? 0).toFixed(1)}%`
                : String(kpi.numericValue ?? 0);
          const deltaLabel =
            typeof kpi.deltaPercent === 'number'
              ? `${kpi.deltaPercent >= 0 ? '+' : ''}${kpi.deltaPercent.toFixed(1)}% vs compare`
              : kpi.helperText ?? '';

          return React.createElement(
            View,
            { key: kpi.id, style: pdfStyles.kpiCard },
            React.createElement(Text, { style: pdfStyles.kpiLabel }, kpi.label),
            React.createElement(Text, { style: pdfStyles.kpiValue }, val),
            deltaLabel
              ? React.createElement(Text, { style: pdfStyles.kpiDelta }, deltaLabel)
              : null,
          );
        }),
      ),
      // Chart Visual (validated PNG snapshot or vector SVG fallback)
      React.createElement(
        Text,
        { style: pdfStyles.sectionTitle },
        `Visual Overview (${report.seriesLabels.primary}${report.seriesLabels.secondary ? ` vs ${report.seriesLabels.secondary}` : ''})`,
      ),
      chartImageDataUrl && chartImageDataUrl.startsWith('data:image/png;base64,')
        ? React.createElement(
            View,
            { style: pdfStyles.chartContainer },
            React.createElement(PdfImage, {
              src: chartImageDataUrl,
              style: pdfStyles.chartImage,
            }),
          )
        : React.createElement(VectorPdfBarChart, { report }),
      // Data Table
      React.createElement(Text, { style: pdfStyles.sectionTitle }, 'Detailed Breakdown'),
      React.createElement(
        View,
        { style: pdfStyles.tableHeader },
        ...report.columns.map((col) =>
          React.createElement(
            Text,
            {
              key: col.key,
              style: col.align === 'right' ? [pdfStyles.thCell, pdfStyles.rightText] : pdfStyles.thCell,
            },
            col.label,
          ),
        ),
      ),
      ...report.rows.slice(0, 150).map((row, rIdx) =>
        React.createElement(
          View,
          {
            key: `row-${rIdx}`,
            style: rIdx % 2 === 1 ? [pdfStyles.tableRow, pdfStyles.tableRowAlt] : pdfStyles.tableRow,
            wrap: false,
          },
          ...report.columns.map((col) =>
            React.createElement(
              Text,
              {
                key: col.key,
                style:
                  col.align === 'right'
                    ? [pdfStyles.tdCell, pdfStyles.rightText]
                    : pdfStyles.tdCell,
              },
              formatCellValue(row[col.key], col, report.currency),
            ),
          ),
        ),
      ),
      // Disclaimer
      React.createElement(Text, { style: pdfStyles.disclaimer }, report.disclaimer),
      // Dynamic Page Number Footer
      React.createElement(
        View,
        { style: pdfStyles.footer, fixed: true },
        React.createElement(Text, null, `${APP_CONFIG.NAME} · Generated ${generatedLabel}`),
        React.createElement(Text, {
          render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) =>
            `Page ${pageNumber} of ${totalPages}`,
        }),
      ),
    ),
  );

  const output = await renderToBuffer(docElement);
  return Buffer.isBuffer(output) ? output : Buffer.from(output);
}

/**
 * Generates a multi-worksheet Excel workbook (.xlsx) using ExcelJS with formula sanitization.
 */
export async function renderReportExcelBuffer(report: ReportResultDTO): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_CONFIG.NAME;
  workbook.created = new Date(report.generatedAt);

  // Sheet 1: Executive Summary
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 24 },
    { header: 'Delta / Notes', key: 'notes', width: 28 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  summarySheet.addRow({ metric: 'Report Title', value: sanitizeSpreadsheetCell(report.title), notes: '' });
  summarySheet.addRow({ metric: 'Period', value: sanitizeSpreadsheetCell(report.period.label), notes: report.compare.label ? `Compare: ${report.compare.label}` : '' });
  summarySheet.addRow({ metric: 'Currency', value: report.currency, notes: `Generated ${report.generatedAt.slice(0, 10)}` });
  summarySheet.addRow({ metric: '', value: '', notes: '' });

  for (const kpi of report.kpis) {
    const val =
      kpi.unit === 'money'
        ? fromMinor(kpi.valueMinor ?? 0, report.currency)
        : kpi.unit === 'percent'
          ? `${(kpi.numericValue ?? 0).toFixed(1)}%`
          : kpi.numericValue ?? 0;
    const notes =
      typeof kpi.deltaPercent === 'number'
        ? `${kpi.deltaPercent >= 0 ? '+' : ''}${kpi.deltaPercent.toFixed(1)}%`
        : sanitizeSpreadsheetCell(kpi.helperText ?? '');
    summarySheet.addRow({
      metric: sanitizeSpreadsheetCell(kpi.label),
      value: val,
      notes,
    });
  }

  // Sheet 2: Detailed Breakdown
  const dataSheet = workbook.addWorksheet('Breakdown');
  dataSheet.columns = report.columns.map((col) => ({
    header: sanitizeSpreadsheetCell(col.label),
    key: col.key,
    width: col.format === 'text' ? 26 : 18,
  }));
  dataSheet.getRow(1).font = { bold: true };

  for (const row of report.rows) {
    const record: Record<string, string | number> = {};
    for (const col of report.columns) {
      const raw = row[col.key];
      if (col.format === 'money' && typeof raw === 'number') {
        record[col.key] = fromMinor(raw, report.currency);
      } else if (typeof raw === 'number') {
        record[col.key] = raw;
      } else if (typeof raw === 'string') {
        record[col.key] = sanitizeSpreadsheetCell(raw);
      } else {
        record[col.key] = raw === null || raw === undefined ? '' : String(raw);
      }
    }
    dataSheet.addRow(record);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Generates an RFC-4180 CSV file with UTF-8 BOM and spreadsheet formula neutralization.
 */
export function renderReportCsvString(report: ReportResultDTO): string {
  const lines: string[] = [];
  lines.push(report.columns.map((col) => escapeCsvField(col.label)).join(','));

  for (const row of report.rows) {
    const cells = report.columns.map((col) => {
      const raw = row[col.key];
      if (col.format === 'money' && typeof raw === 'number') {
        return escapeCsvField(fromMinor(raw, report.currency).toFixed(2));
      }
      if (col.format === 'percent' && typeof raw === 'number') {
        return escapeCsvField(`${raw.toFixed(1)}%`);
      }
      return escapeCsvField(raw);
    });
    lines.push(cells.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * Builds a clean, safe filename for downloaded report exports.
 */
export function buildReportFilename(title: string, format: 'pdf' | 'xlsx' | 'csv'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const stamp = new Date().toISOString().slice(0, 10);
  return `finflow-${slug || 'report'}-${stamp}.${format}`;
}

import { describe, expect, it } from 'bun:test';
import { REPORT_DISCLAIMER } from '@/constants/reports';
import {
  buildFinancialYearWindow,
  computeDeltaMetric,
  computeNextScheduleRunAt,
  enumerateMonthKeys,
  escapeCsvField,
  getFinancialYearStart,
  resolveCompareDateWindow,
  resolveReportDateWindow,
  sanitizeSpreadsheetCell,
  splitDateRangeIntoChunks,
} from '../calculations';
import {
  buildReportFilename,
  renderReportCsvString,
  renderReportExcelBuffer,
  renderReportPdfBuffer,
} from '../exporters';
import {
  createSavedReportSchema,
  createScheduleSchema,
  exportReportSchema,
  type ReportResultDTO,
} from '../schema';

describe('Reports financial year, period windows & chunking', () => {
  it('resolves April-to-March financial year start accurately across Q1 and Q2+', () => {
    expect(getFinancialYearStart(new Date('2026-02-15T00:00:00Z'))).toBe(2025);
    expect(getFinancialYearStart(new Date('2026-04-01T00:00:00Z'))).toBe(2026);

    const fy = buildFinancialYearWindow(2025);
    expect(fy.from.toISOString()).toBe('2025-04-01T00:00:00.000Z');
    expect(fy.to.toISOString()).toBe('2026-03-31T23:59:59.999Z');
    expect(fy.label).toContain('FY 2025-26');
  });

  it('computes previous_period and previous_year compare windows accurately', () => {
    const now = new Date('2026-05-15T12:00:00Z');
    const thisMonth = resolveReportDateWindow({ preset: 'this_month' }, now);
    expect(thisMonth.from.toISOString().slice(0, 10)).toBe('2026-05-01');
    expect(thisMonth.to.toISOString().slice(0, 10)).toBe('2026-05-31');

    const prevMonth = resolveCompareDateWindow(thisMonth, 'previous_period');
    expect(prevMonth?.from.toISOString().slice(0, 10)).toBe('2026-04-01');
    expect(prevMonth?.to.toISOString().slice(0, 10)).toBe('2026-04-30');

    const prevYear = resolveCompareDateWindow(thisMonth, 'previous_year');
    expect(prevYear?.from.toISOString().slice(0, 10)).toBe('2025-05-01');
    expect(prevYear?.to.toISOString().slice(0, 10)).toBe('2025-05-31');
  });

  it('splits wide annual windows into <= 90-day chunks without gaps or overlaps', () => {
    const fy = buildFinancialYearWindow(2025);
    const chunks = splitDateRangeIntoChunks(fy.from, fy.to, 90);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    expect(chunks[0].from.getTime()).toBe(fy.from.getTime());
    expect(chunks[chunks.length - 1].to.getTime()).toBe(fy.to.getTime());

    for (let i = 1; i < chunks.length; i += 1) {
      expect(chunks[i].from.getTime()).toBe(chunks[i - 1].to.getTime() + 1);
    }
  });

  it('enumerates all inclusive YYYY-MM month keys cleanly', () => {
    const fy = buildFinancialYearWindow(2025);
    const months = enumerateMonthKeys(fy.from, fy.to);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2025-04');
    expect(months[11]).toBe('2026-03');
  });
});

describe('Reports deltas, scheduling & formula safety', () => {
  it('computes exact integer minor-unit delta and 1-decimal percentage change', () => {
    const result = computeDeltaMetric(150_000, 100_000);
    expect(result.deltaMinor).toBe(50_000);
    expect(result.deltaPercent).toBe(50);

    const drop = computeDeltaMetric(80_000, 100_000);
    expect(drop.deltaMinor).toBe(-20_000);
    expect(drop.deltaPercent).toBe(-20);
  });

  it('neutralizes spreadsheet formula injection in CSV and Excel cells', () => {
    expect(sanitizeSpreadsheetCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeSpreadsheetCell('+1234')).toBe("'+1234");
    expect(sanitizeSpreadsheetCell('@SUM(A1:A5)')).toBe("'@SUM(A1:A5)");
    expect(sanitizeSpreadsheetCell('Groceries')).toBe('Groceries');
    expect(escapeCsvField('Rent, "Apt 4B"')).toBe('"Rent, ""Apt 4B"""');
  });

  it('calculates next weekly and monthly schedule timestamps in UTC', () => {
    const base = new Date('2026-05-10T10:00:00Z'); // Sunday
    const weekly = computeNextScheduleRunAt({ frequency: 'weekly', dayOfWeek: 1, dayOfMonth: 1 }, base);
    expect(weekly.getUTCDay()).toBe(1); // Monday
    expect(weekly.getTime()).toBeGreaterThan(base.getTime());

    const monthly = computeNextScheduleRunAt({ frequency: 'monthly', dayOfWeek: 1, dayOfMonth: 5 }, base);
    expect(monthly.getUTCMonth()).toBe(5); // June (0-indexed)
    expect(monthly.getUTCDate()).toBe(5);
  });
});

describe('Reports PDF, Excel & CSV exporters + Zod validation', () => {
  const sampleReport: ReportResultDTO = {
    reportType: 'monthly_summary',
    title: 'Monthly Summary',
    subtitle: 'Income, expenses, and net savings',
    currency: 'INR',
    generatedAt: '2026-05-15T10:00:00.000Z',
    period: {
      from: '2026-05-01T00:00:00.000Z',
      to: '2026-05-31T23:59:59.999Z',
      label: 'May 2026',
      preset: 'this_month',
      chunkCount: 1,
    },
    compare: {
      mode: 'previous_period',
      from: '2026-04-01T00:00:00.000Z',
      to: '2026-04-30T23:59:59.999Z',
      label: 'Apr 2026',
    },
    chartType: 'composed',
    groupBy: 'day',
    metric: 'sum',
    dataSource: 'all',
    kpis: [
      { id: 'income', label: 'Total Income', valueMinor: 12_500_000, unit: 'money', tone: 'positive', deltaPercent: 4.2 },
      { id: 'expenses', label: 'Total Expenses', valueMinor: 6_200_000, unit: 'money', tone: 'negative', deltaPercent: -3.1 },
    ],
    series: [
      { key: '2026-05-01', label: '2026-05-01', primaryMinor: 12_500_000, secondaryMinor: 1_200_000, netMinor: 11_300_000, count: 2, averageMinor: 6_850_000 },
      { key: '2026-05-05', label: '2026-05-05', primaryMinor: 0, secondaryMinor: 5_000_000, netMinor: -5_000_000, count: 3, averageMinor: 1_666_667 },
    ],
    seriesLabels: { primary: 'Income', secondary: 'Expenses', net: 'Net Savings' },
    columns: [
      { key: 'period', label: 'Date', align: 'left', format: 'text' },
      { key: 'income', label: 'Income', align: 'right', format: 'money' },
      { key: 'expenses', label: 'Expenses', align: 'right', format: 'money' },
      { key: 'net', label: 'Net Savings', align: 'right', format: 'money' },
    ],
    rows: [
      { period: '2026-05-01', income: 12_500_000, expenses: 1_200_000, net: 11_300_000 },
      { period: '=FORMULA', income: 0, expenses: 5_000_000, net: -5_000_000 },
    ],
    filterOptions: { accounts: [], categories: [], tags: [] },
    cached: false,
    disclaimer: REPORT_DISCLAIMER,
  };

  it('renders valid CSV, Excel (.xlsx), and PDF (@react-pdf/renderer) outputs', async () => {
    const csv = renderReportCsvString(sampleReport);
    expect(csv).toContain('Date,Income,Expenses,Net Savings');
    expect(csv).toContain("'=FORMULA");
    expect(csv).toContain('125000.00');

    const xlsx = await renderReportExcelBuffer(sampleReport);
    expect(xlsx.byteLength).toBeGreaterThan(1000);
    expect(xlsx.subarray(0, 2).toString('utf8')).toBe('PK'); // ZIP/XLSX magic bytes

    const pdf = await renderReportPdfBuffer(sampleReport);
    expect(pdf.byteLength).toBeGreaterThan(1000);
    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    expect(buildReportFilename('Tax Helper FY 2025-26!', 'pdf')).toMatch(
      /^finflow-tax-helper-fy-2025-26-\d{4}-\d{2}-\d{2}\.pdf$/,
    );
  });

  it('validates saved report, schedule, and export schemas while rejecting unsafe chart URLs', () => {
    expect(
      exportReportSchema.safeParse({
        reportType: 'monthly_summary',
        format: 'pdf',
        chartImageDataUrl: 'http://169.254.169.254/latest/meta-data',
      }).success,
    ).toBe(false);

    expect(
      exportReportSchema.safeParse({
        reportType: 'monthly_summary',
        format: 'pdf',
        chartImageDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }).success,
    ).toBe(false);

    expect(
      exportReportSchema.safeParse({
        reportType: 'tax_helper',
        format: 'pdf',
        chartImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }).success,
    ).toBe(true);

    expect(
      createSavedReportSchema.safeParse({
        name: 'My Q1 Expenses',
        reportType: 'custom',
        config: {
          datePreset: 'last_3_months',
          compare: 'previous_period',
          groupBy: 'merchant',
          metric: 'average',
          dataSource: 'expenses',
          chartType: 'bar',
          filters: { accountIds: [], categoryIds: [], tags: [], deductibleCategoryIds: [] },
        },
      }).success,
    ).toBe(true);

    expect(
      createScheduleSchema.safeParse({
        name: 'Monthly PDF',
        reportType: 'monthly_summary',
        frequency: 'monthly',
        dayOfMonth: 31, // max 28
      }).success,
    ).toBe(false);
  });
});

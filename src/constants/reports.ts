export const PREBUILT_REPORT_TYPES = [
  'monthly_summary',
  'annual_summary',
  'category',
  'cash_flow',
  'net_worth',
  'account',
  'investment_performance',
  'loans_lending',
  'group_settlement',
  'tax_helper',
] as const;

export type PrebuiltReportType = (typeof PREBUILT_REPORT_TYPES)[number];

export const ALL_REPORT_TYPES = [...PREBUILT_REPORT_TYPES, 'custom'] as const;
export type ReportType = (typeof ALL_REPORT_TYPES)[number];

export const REPORT_GROUP_BY_OPTIONS = [
  'day',
  'week',
  'month',
  'category',
  'account',
  'tag',
  'merchant',
] as const;

export type ReportGroupBy = (typeof REPORT_GROUP_BY_OPTIONS)[number];

export const REPORT_METRIC_OPTIONS = ['sum', 'count', 'average'] as const;
export type ReportMetric = (typeof REPORT_METRIC_OPTIONS)[number];

export const REPORT_CHART_TYPES = ['bar', 'line', 'area', 'pie', 'composed'] as const;
export type ReportChartType = (typeof REPORT_CHART_TYPES)[number];

export const REPORT_DATA_SOURCES = ['expenses', 'income', 'all'] as const;
export type ReportDataSource = (typeof REPORT_DATA_SOURCES)[number];

export const REPORT_COMPARE_MODES = ['none', 'previous_period', 'previous_year'] as const;
export type ReportCompareMode = (typeof REPORT_COMPARE_MODES)[number];

export const REPORT_EXPORT_FORMATS = ['pdf', 'xlsx', 'csv'] as const;
export type ReportExportFormat = (typeof REPORT_EXPORT_FORMATS)[number];

export const REPORT_SCHEDULE_FREQUENCIES = ['weekly', 'monthly'] as const;
export type ReportScheduleFrequency = (typeof REPORT_SCHEDULE_FREQUENCIES)[number];

export const REPORT_DATE_PRESETS = [
  'this_month',
  'last_month',
  'last_3_months',
  'last_6_months',
  'this_year',
  'last_year',
  'current_fy',
  'previous_fy',
  'custom',
] as const;

export type ReportDatePreset = (typeof REPORT_DATE_PRESETS)[number];

export const REPORT_LIMITS = {
  MAX_SAVED_REPORTS_PER_USER: 50,
  MAX_SCHEDULES_PER_USER: 5,
  MAX_SHARE_LINKS_PER_USER: 25,
  MAX_NAME_LENGTH: 80,
  MAX_DESCRIPTION_LENGTH: 280,
  MAX_CHUNK_DAYS: 90,
  MAX_TABLE_ROWS: 500,
  MAX_CHART_IMAGE_BYTES: 1_500_000,
  DEFAULT_SHARE_EXPIRY_HOURS: 72,
  MIN_SHARE_EXPIRY_HOURS: 1,
  MAX_SHARE_EXPIRY_HOURS: 24 * 30,
} as const;

export interface PrebuiltReportDefinition {
  type: PrebuiltReportType;
  title: string;
  shortTitle: string;
  description: string;
  category: 'overview' | 'cashflow' | 'wealth' | 'tax';
  defaultChartType: ReportChartType;
  supportsCompare: boolean;
  defaultPreset: ReportDatePreset;
}

export const PREBUILT_REPORT_CATALOG: readonly PrebuiltReportDefinition[] = [
  {
    type: 'monthly_summary',
    title: 'Monthly Summary',
    shortTitle: 'Monthly',
    description: 'Income, expenses, net savings, savings rate, and top category drivers for the selected month.',
    category: 'overview',
    defaultChartType: 'composed',
    supportsCompare: true,
    defaultPreset: 'this_month',
  },
  {
    type: 'annual_summary',
    title: 'Annual Summary',
    shortTitle: 'Annual',
    description: 'Month-by-month 12-month performance, cumulative savings, and year-over-year comparison.',
    category: 'overview',
    defaultChartType: 'bar',
    supportsCompare: true,
    defaultPreset: 'this_year',
  },
  {
    type: 'category',
    title: 'Category Breakdown',
    shortTitle: 'Categories',
    description: 'Spending and income share by category with transaction count, average ticket, and period delta.',
    category: 'cashflow',
    defaultChartType: 'pie',
    supportsCompare: true,
    defaultPreset: 'this_month',
  },
  {
    type: 'cash_flow',
    title: 'Cash Flow Statement',
    shortTitle: 'Cash Flow',
    description: 'Inflows vs outflows over time, net cash velocity, and running cumulative cash position.',
    category: 'cashflow',
    defaultChartType: 'area',
    supportsCompare: true,
    defaultPreset: 'last_6_months',
  },
  {
    type: 'net_worth',
    title: 'Net Worth Over Time',
    shortTitle: 'Net Worth',
    description: 'Historical trajectory across liquid accounts, investment holdings, receivables, and liabilities.',
    category: 'wealth',
    defaultChartType: 'area',
    supportsCompare: true,
    defaultPreset: 'last_6_months',
  },
  {
    type: 'account',
    title: 'Account Activity Report',
    shortTitle: 'Accounts',
    description: 'Opening vs closing balances, inflows, outflows, transfers, and utilization per account.',
    category: 'cashflow',
    defaultChartType: 'bar',
    supportsCompare: true,
    defaultPreset: 'this_month',
  },
  {
    type: 'investment_performance',
    title: 'Investment Performance',
    shortTitle: 'Investments',
    description: 'Asset allocation, invested cost basis, current valuation, unrealized P&L, and dividends/interest.',
    category: 'wealth',
    defaultChartType: 'bar',
    supportsCompare: false,
    defaultPreset: 'this_year',
  },
  {
    type: 'loans_lending',
    title: 'Loans & Lending Ledger',
    shortTitle: 'Lending',
    description: 'Outstanding lent vs borrowed principals, accrued interest, repayments collected, and overdue exposure.',
    category: 'wealth',
    defaultChartType: 'bar',
    supportsCompare: false,
    defaultPreset: 'this_year',
  },
  {
    type: 'group_settlement',
    title: 'Group Settlement Report',
    shortTitle: 'Groups',
    description: 'Shared expenses paid, your split share, settlements recorded, and net receivable or payable per group.',
    category: 'cashflow',
    defaultChartType: 'bar',
    supportsCompare: false,
    defaultPreset: 'last_6_months',
  },
  {
    type: 'tax_helper',
    title: 'Tax Helper (Apr – Mar FY)',
    shortTitle: 'Tax Helper',
    description: 'Financial-year income by source, user-flagged deductible categories, plus interest and dividend totals.',
    category: 'tax',
    defaultChartType: 'bar',
    supportsCompare: true,
    defaultPreset: 'current_fy',
  },
] as const;

export const PREBUILT_REPORT_MAP: Record<PrebuiltReportType, PrebuiltReportDefinition> =
  PREBUILT_REPORT_CATALOG.reduce(
    (acc, item) => {
      acc[item.type] = item;
      return acc;
    },
    {} as Record<PrebuiltReportType, PrebuiltReportDefinition>,
  );

export const REPORT_CATEGORY_LABELS: Record<PrebuiltReportDefinition['category'], string> = {
  overview: 'Executive Overview',
  cashflow: 'Cash Flow & Spending',
  wealth: 'Wealth & Liabilities',
  tax: 'Tax & Compliance',
};

export const REPORT_GROUP_BY_LABELS: Record<ReportGroupBy, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  category: 'Category',
  account: 'Account',
  tag: 'Tag',
  merchant: 'Merchant',
};

export const REPORT_METRIC_LABELS: Record<ReportMetric, string> = {
  sum: 'Total Amount',
  count: 'Transaction Count',
  average: 'Average Amount',
};

export const REPORT_CHART_TYPE_LABELS: Record<ReportChartType, string> = {
  bar: 'Bar Chart',
  line: 'Line Chart',
  area: 'Area Chart',
  pie: 'Donut / Pie Chart',
  composed: 'Combined Bar & Line',
};

export const REPORT_COMPARE_LABELS: Record<ReportCompareMode, string> = {
  none: 'No comparison',
  previous_period: 'vs Previous Period',
  previous_year: 'vs Same Period Last Year',
};

export const DEFAULT_DEDUCTIBLE_CATEGORY_KEYWORDS = [
  'insurance',
  'health',
  'medical',
  'education',
  'charity',
  'donation',
  'rent',
  'tax',
  'investment',
  'ppf',
  'nps',
  'elss',
] as const;

export const REPORT_DISCLAIMER =
  'Informational financial summary generated from your FinFlow ledger. Verify tax figures with a qualified chartered accountant before filing.';

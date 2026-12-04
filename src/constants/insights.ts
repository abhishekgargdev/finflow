export const INSIGHTS_DATA_SOURCES = [
  'income',
  'expenses',
  'transactions',
  'accounts',
  'budgets',
  'bills',
  'loans',
  'group_expenses',
  'investments',
  'net_worth',
  'goals',
] as const;

export type InsightsDataSource = (typeof INSIGHTS_DATA_SOURCES)[number];

export const CHART_TYPES = [
  'line',
  'area',
  'stacked_area',
  'bar',
  'horizontal_bar',
  'grouped_bar',
  'stacked_bar',
  'stacked_bar_100',
  'combo',
  'pie',
  'donut',
  'radar',
  'scatter',
  'bubble',
  'treemap',
  'funnel',
  'waterfall',
  'gauge',
  'radial_progress',
  'heatmap',
  'calendar_heatmap',
  'sankey',
  'sparkline',
  'kpi_card',
  'table',
  'pivot_table',
] as const;

export type InsightChartType = (typeof CHART_TYPES)[number];

export const CHART_METRIC_AGGREGATIONS = [
  'sum',
  'count',
  'avg',
  'min',
  'max',
  'median',
  'distinct_count',
  'percent_of_total',
  'running_total',
  'growth_pct',
] as const;

export type ChartMetricAggregation = (typeof CHART_METRIC_AGGREGATIONS)[number];

export const CHART_TIME_GRAINS = ['day', 'week', 'month', 'quarter', 'year'] as const;
export type ChartTimeGrain = (typeof CHART_TIME_GRAINS)[number];

export const CHART_DATE_PRESETS = [
  'this_month',
  'last_month',
  'last_30_days',
  '3m',
  '6m',
  'ytd',
  'last_12_months',
  'this_fy',
  'all_time',
  'custom',
  'inheritFromDashboard',
] as const;

export type ChartDatePreset = (typeof CHART_DATE_PRESETS)[number];

export const CHART_COMPARISON_MODES = ['none', 'previous_period', 'previous_year'] as const;
export type ChartComparisonMode = (typeof CHART_COMPARISON_MODES)[number];

export const FILTER_OPERATORS = [
  'eq',
  'neq',
  'in',
  'nin',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'starts_with',
  'exists',
] as const;

export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export const NUMBER_FORMATS = ['currency', 'compact_currency', 'number', 'percent', 'integer'] as const;
export type ChartNumberFormat = (typeof NUMBER_FORMATS)[number];

export const CHART_COLOR_SCHEMES = [
  'ocean',
  'emerald',
  'sunset',
  'aurora',
  'slate',
  'categorical',
] as const;

export type ChartColorScheme = (typeof CHART_COLOR_SCHEMES)[number];

export const CHART_COLOR_PALETTES: Record<ChartColorScheme, readonly string[]> = {
  ocean: ['#38BDF8', '#2563EB', '#2DD4BF', '#818CF8', '#0EA5E9', '#60A5FA', '#06B6D4', '#3B82F6'],
  emerald: ['#22C55E', '#10B981', '#14B8A6', '#84CC16', '#34D399', '#059669', '#2DD4BF', '#4ADE80'],
  sunset: ['#F59E0B', '#F97316', '#FB7185', '#EC4899', '#EF4444', '#FBBF24', '#F43F5E', '#FB923C'],
  aurora: ['#38BDF8', '#22C55E', '#A78BFA', '#F59E0B', '#FB7185', '#2DD4BF', '#60A5FA', '#F472B6'],
  slate: ['#64748B', '#475569', '#94A3B8', '#38BDF8', '#CBD5E1', '#334155', '#0EA5E9', '#1E293B'],
  categorical: ['#38BDF8', '#22C55E', '#F59E0B', '#A78BFA', '#FB7185', '#2DD4BF', '#F97316', '#60A5FA'],
};

export const INSIGHTS_LIMITS = {
  MAX_SAVED_CHARTS: 100,
  MAX_DASHBOARDS: 12,
  MAX_WIDGETS_PER_DASHBOARD: 24,
  MAX_MOBILE_VISIBLE_WIDGETS: 12,
  MAX_QUERY_GROUPS: 5000,
  DEFAULT_QUERY_LIMIT: 500,
  QUERY_TIMEOUT_MS: 8000,
  MAX_VERSIONS_PER_CHART: 30,
  MAX_FILTERS: 25,
  MAX_FILTER_DEPTH: 3,
  MAX_CALCULATED_FIELDS: 6,
  MAX_SHARE_EXPIRY_DAYS: 30,
  MAX_DIMENSIONS: 3,
  MAX_METRICS: 6,
  MAX_TAGS: 10,
  INVESTMENT_DISCLAIMER: 'Educational information, not financial advice.',
} as const;

export type DimensionFieldType = 'date' | 'string' | 'number' | 'boolean';
export type MetricValueType = 'money' | 'number' | 'percent' | 'count';

export interface DimensionDefinition {
  key: string;
  label: string;
  mongoPath: string;
  valueType: DimensionFieldType;
  timePart?: 'date' | 'week' | 'month' | 'quarter' | 'year' | 'weekday' | 'hour';
  lookup?: 'category' | 'account' | 'group' | 'holding';
  isArray?: boolean;
}

export interface MetricDefinition {
  key: string;
  label: string;
  mongoPath: string;
  valueType: MetricValueType;
  allowedAggregations: readonly ChartMetricAggregation[];
  isComputedExpr?: 'holding_invested' | 'goal_remaining' | 'goal_progress_pct' | 'net_cashflow';
}

export interface FilterFieldDefinition {
  key: string;
  label: string;
  mongoPath: string;
  valueType: DimensionFieldType;
  allowedOperators: readonly FilterOperator[];
  enumValues?: readonly string[];
}

export interface DataSourceConfig {
  id: InsightsDataSource;
  label: string;
  description: string;
  collection: string;
  dateField: string | null;
  supportsDrillDown: boolean;
  isInvestmentRelated?: boolean;
  defaultDimension: string;
  defaultMetric: string;
  dimensions: readonly DimensionDefinition[];
  metrics: readonly MetricDefinition[];
  filters: readonly FilterFieldDefinition[];
}

const STRING_OPS: readonly FilterOperator[] = ['eq', 'neq', 'in', 'nin', 'contains', 'starts_with'];
const ENUM_OPS: readonly FilterOperator[] = ['eq', 'neq', 'in', 'nin'];
const NUMBER_OPS: readonly FilterOperator[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte'];
const DATE_OPS: readonly FilterOperator[] = ['gte', 'lte', 'gt', 'lt'];
const BOOL_OPS: readonly FilterOperator[] = ['eq', 'neq'];

const ALL_MONEY_AGGS: readonly ChartMetricAggregation[] = [
  'sum',
  'avg',
  'min',
  'max',
  'median',
  'count',
  'percent_of_total',
  'running_total',
  'growth_pct',
];

const COUNT_AGGS: readonly ChartMetricAggregation[] = [
  'count',
  'distinct_count',
  'percent_of_total',
  'running_total',
  'growth_pct',
];

function buildTimeDimensions(dateField: string): DimensionDefinition[] {
  return [
    { key: 'date', label: 'Date', mongoPath: dateField, valueType: 'date', timePart: 'date' },
    { key: 'week', label: 'Week', mongoPath: dateField, valueType: 'date', timePart: 'week' },
    { key: 'month', label: 'Month', mongoPath: dateField, valueType: 'date', timePart: 'month' },
    { key: 'quarter', label: 'Quarter', mongoPath: dateField, valueType: 'date', timePart: 'quarter' },
    { key: 'year', label: 'Year', mongoPath: dateField, valueType: 'date', timePart: 'year' },
    { key: 'weekday', label: 'Weekday', mongoPath: dateField, valueType: 'string', timePart: 'weekday' },
    { key: 'hour', label: 'Hour of Day', mongoPath: dateField, valueType: 'string', timePart: 'hour' },
  ];
}

/**
 * Whitelisted DataSourceRegistry governing every collection, dimension, metric,
 * and filter accepted by the Insights Studio QueryCompiler and Builder UI.
 */
export const DATA_SOURCE_REGISTRY: Record<InsightsDataSource, DataSourceConfig> = {
  expenses: {
    id: 'expenses',
    label: 'Expenses',
    description: 'Categorized spending across merchants, accounts, payment methods, and tags.',
    collection: 'expenses',
    dateField: 'date',
    supportsDrillDown: true,
    defaultDimension: 'category',
    defaultMetric: 'amount',
    dimensions: [
      ...buildTimeDimensions('date'),
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', lookup: 'category' },
      { key: 'subcategory', label: 'Subcategory', mongoPath: 'subCategoryId', valueType: 'string', lookup: 'category' },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', lookup: 'account' },
      { key: 'merchant', label: 'Merchant', mongoPath: 'merchant', valueType: 'string' },
      { key: 'payment_method', label: 'Payment Method', mongoPath: 'paymentMethod', valueType: 'string' },
      { key: 'tag', label: 'Tag', mongoPath: 'tags', valueType: 'string', isArray: true },
      { key: 'currency', label: 'Currency', mongoPath: 'currency', valueType: 'string' },
      { key: 'is_recurring', label: 'Recurring', mongoPath: 'isRecurring', valueType: 'boolean' },
    ],
    metrics: [
      { key: 'amount', label: 'Expense Amount', mongoPath: 'amount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'records', label: 'Transactions', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
      { key: 'merchant_count', label: 'Unique Merchants', mongoPath: 'normalizedMerchant', valueType: 'count', allowedAggregations: ['distinct_count', 'count'] },
    ],
    filters: [
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'merchant', label: 'Merchant', mongoPath: 'merchant', valueType: 'string', allowedOperators: STRING_OPS },
      { key: 'payment_method', label: 'Payment Method', mongoPath: 'paymentMethod', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'tag', label: 'Tag', mongoPath: 'tags', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'amount', label: 'Amount (minor units)', mongoPath: 'amount', valueType: 'number', allowedOperators: NUMBER_OPS },
      { key: 'is_recurring', label: 'Recurring', mongoPath: 'isRecurring', valueType: 'boolean', allowedOperators: BOOL_OPS },
      { key: 'date', label: 'Date', mongoPath: 'date', valueType: 'date', allowedOperators: DATE_OPS },
    ],
  },
  income: {
    id: 'income',
    label: 'Income',
    description: 'Salary, freelance payouts, dividends, interest, and other inflows.',
    collection: 'incomes',
    dateField: 'date',
    supportsDrillDown: true,
    defaultDimension: 'month',
    defaultMetric: 'amount',
    dimensions: [
      ...buildTimeDimensions('date'),
      { key: 'category', label: 'Income Source', mongoPath: 'categoryId', valueType: 'string', lookup: 'category' },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', lookup: 'account' },
      { key: 'title', label: 'Title', mongoPath: 'title', valueType: 'string' },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string' },
      { key: 'tag', label: 'Tag', mongoPath: 'tags', valueType: 'string', isArray: true },
      { key: 'currency', label: 'Currency', mongoPath: 'currency', valueType: 'string' },
    ],
    metrics: [
      { key: 'amount', label: 'Income Amount', mongoPath: 'amount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'records', label: 'Inflow Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'category', label: 'Income Source', mongoPath: 'categoryId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'title', label: 'Title', mongoPath: 'title', valueType: 'string', allowedOperators: STRING_OPS },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['received', 'pending', 'scheduled'] },
      { key: 'amount', label: 'Amount (minor units)', mongoPath: 'amount', valueType: 'number', allowedOperators: NUMBER_OPS },
      { key: 'date', label: 'Date', mongoPath: 'date', valueType: 'date', allowedOperators: DATE_OPS },
    ],
  },
  transactions: {
    id: 'transactions',
    label: 'All Transactions (Income + Expenses)',
    description: 'Unified ledger combining inflows and outflows for savings rate, net cash flow, and Sankey flows.',
    collection: 'unified_transactions',
    dateField: 'date',
    supportsDrillDown: true,
    defaultDimension: 'month',
    defaultMetric: 'income',
    dimensions: [
      ...buildTimeDimensions('date'),
      { key: 'flow_type', label: 'Flow Type', mongoPath: 'flowType', valueType: 'string' },
      { key: 'source_label', label: 'Source / Category', mongoPath: 'sourceLabel', valueType: 'string' },
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', lookup: 'category' },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', lookup: 'account' },
      { key: 'merchant', label: 'Merchant / Title', mongoPath: 'merchant', valueType: 'string' },
      { key: 'payment_method', label: 'Payment Method', mongoPath: 'paymentMethod', valueType: 'string' },
    ],
    metrics: [
      { key: 'income', label: 'Income', mongoPath: 'incomeAmount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'expenses', label: 'Expenses', mongoPath: 'expenseAmount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'net_cashflow', label: 'Net Cash Flow', mongoPath: 'signedAmount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS, isComputedExpr: 'net_cashflow' },
      { key: 'amount', label: 'Absolute Volume', mongoPath: 'amount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'records', label: 'Transaction Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'flow_type', label: 'Flow Type', mongoPath: 'flowType', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['income', 'expense'] },
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'merchant', label: 'Merchant / Title', mongoPath: 'merchant', valueType: 'string', allowedOperators: STRING_OPS },
      { key: 'amount', label: 'Amount (minor units)', mongoPath: 'amount', valueType: 'number', allowedOperators: NUMBER_OPS },
    ],
  },
  accounts: {
    id: 'accounts',
    label: 'Accounts & Balances',
    description: 'Bank accounts, cash, digital wallets, and credit card balances.',
    collection: 'accounts',
    dateField: 'updatedAt',
    supportsDrillDown: false,
    defaultDimension: 'name',
    defaultMetric: 'current_balance',
    dimensions: [
      { key: 'name', label: 'Account Name', mongoPath: 'name', valueType: 'string' },
      { key: 'type', label: 'Account Type', mongoPath: 'type', valueType: 'string' },
      { key: 'bank_name', label: 'Institution', mongoPath: 'bankName', valueType: 'string' },
      { key: 'currency', label: 'Currency', mongoPath: 'currency', valueType: 'string' },
      { key: 'is_archived', label: 'Archived', mongoPath: 'isArchived', valueType: 'boolean' },
    ],
    metrics: [
      { key: 'current_balance', label: 'Current Balance', mongoPath: 'currentBalance', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'opening_balance', label: 'Opening Balance', mongoPath: 'openingBalance', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'credit_limit', label: 'Credit Limit', mongoPath: 'creditLimit', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'records', label: 'Account Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'type', label: 'Account Type', mongoPath: 'type', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['bank', 'cash', 'wallet', 'credit_card', 'investment', 'loan'] },
      { key: 'is_archived', label: 'Archived', mongoPath: 'isArchived', valueType: 'boolean', allowedOperators: BOOL_OPS },
      { key: 'current_balance', label: 'Balance (minor units)', mongoPath: 'currentBalance', valueType: 'number', allowedOperators: NUMBER_OPS },
    ],
  },
  budgets: {
    id: 'budgets',
    label: 'Budgets vs Actual',
    description: 'Monthly and category spending limits paired with actual period expenses.',
    collection: 'budgets',
    dateField: null,
    supportsDrillDown: false,
    defaultDimension: 'category',
    defaultMetric: 'budget_amount',
    dimensions: [
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', lookup: 'category' },
      { key: 'period', label: 'Budget Period', mongoPath: 'period', valueType: 'string' },
    ],
    metrics: [
      { key: 'budget_amount', label: 'Budget Limit', mongoPath: 'amount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'actual_spent', label: 'Actual Spent', mongoPath: 'actualSpent', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'remaining', label: 'Remaining', mongoPath: 'remainingAmount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'utilization_pct', label: 'Utilization %', mongoPath: 'utilizationPct', valueType: 'percent', allowedAggregations: ['avg', 'max', 'min', 'sum'] },
      { key: 'records', label: 'Budget Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'period', label: 'Period', mongoPath: 'period', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['monthly', 'quarterly', 'yearly'] },
    ],
  },
  bills: {
    id: 'bills',
    label: 'Bills & Subscriptions',
    description: 'Recurring utilities, rent, EMIs, insurance, and software subscriptions.',
    collection: 'bills',
    dateField: 'startDate',
    supportsDrillDown: false,
    defaultDimension: 'type',
    defaultMetric: 'amount',
    dimensions: [
      ...buildTimeDimensions('startDate'),
      { key: 'name', label: 'Bill Name', mongoPath: 'name', valueType: 'string' },
      { key: 'type', label: 'Bill Type', mongoPath: 'type', valueType: 'string' },
      { key: 'frequency', label: 'Frequency', mongoPath: 'frequency', valueType: 'string' },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string' },
      { key: 'provider', label: 'Provider', mongoPath: 'provider', valueType: 'string' },
      { key: 'category', label: 'Category', mongoPath: 'categoryId', valueType: 'string', lookup: 'category' },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', lookup: 'account' },
      { key: 'auto_pay', label: 'Auto-Pay', mongoPath: 'autoPay', valueType: 'boolean' },
    ],
    metrics: [
      { key: 'amount', label: 'Bill Amount', mongoPath: 'amount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'records', label: 'Bill Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'type', label: 'Bill Type', mongoPath: 'type', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['utility', 'rent', 'subscription', 'insurance', 'emi', 'credit_card', 'tax', 'other'] },
      { key: 'frequency', label: 'Frequency', mongoPath: 'frequency', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['monthly', 'quarterly', 'yearly', 'custom'] },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['active', 'paused', 'cancelled'] },
      { key: 'auto_pay', label: 'Auto-Pay', mongoPath: 'autoPay', valueType: 'boolean', allowedOperators: BOOL_OPS },
    ],
  },
  loans: {
    id: 'loans',
    label: 'Loans & Lending',
    description: 'Money lent to friends/family and personal loans borrowed with interest.',
    collection: 'loans',
    dateField: 'startDate',
    supportsDrillDown: false,
    defaultDimension: 'counterparty',
    defaultMetric: 'principal',
    dimensions: [
      ...buildTimeDimensions('startDate'),
      { key: 'counterparty', label: 'Person / Lender', mongoPath: 'counterparty.name', valueType: 'string' },
      { key: 'direction', label: 'Direction', mongoPath: 'direction', valueType: 'string' },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string' },
      { key: 'interest_type', label: 'Interest Type', mongoPath: 'interestType', valueType: 'string' },
    ],
    metrics: [
      { key: 'principal', label: 'Principal Amount', mongoPath: 'principal', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'interest_rate', label: 'Interest Rate (%)', mongoPath: 'interestRate', valueType: 'percent', allowedAggregations: ['avg', 'min', 'max'] },
      { key: 'records', label: 'Loan Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'direction', label: 'Direction', mongoPath: 'direction', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['lent', 'borrowed'] },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['active', 'partially_paid', 'settled', 'overdue', 'written_off'] },
      { key: 'counterparty', label: 'Person / Lender', mongoPath: 'counterparty.name', valueType: 'string', allowedOperators: STRING_OPS },
    ],
  },
  group_expenses: {
    id: 'group_expenses',
    label: 'Group Expenses',
    description: 'Shared bills and trip splits across groups and categories.',
    collection: 'group_expenses',
    dateField: 'date',
    supportsDrillDown: false,
    defaultDimension: 'group',
    defaultMetric: 'amount',
    dimensions: [
      ...buildTimeDimensions('date'),
      { key: 'group', label: 'Group', mongoPath: 'groupId', valueType: 'string', lookup: 'group' },
      { key: 'category', label: 'Category', mongoPath: 'category', valueType: 'string' },
      { key: 'split_type', label: 'Split Type', mongoPath: 'splitType', valueType: 'string' },
      { key: 'currency', label: 'Currency', mongoPath: 'currency', valueType: 'string' },
    ],
    metrics: [
      { key: 'amount', label: 'Shared Amount', mongoPath: 'amount', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'records', label: 'Split Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'group', label: 'Group', mongoPath: 'groupId', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'category', label: 'Category', mongoPath: 'category', valueType: 'string', allowedOperators: STRING_OPS },
      { key: 'amount', label: 'Amount (minor units)', mongoPath: 'amount', valueType: 'number', allowedOperators: NUMBER_OPS },
    ],
  },
  investments: {
    id: 'investments',
    label: 'Investments & Portfolio P&L',
    description: 'Holdings allocation, invested cost basis, current market value, and unrealized P&L.',
    collection: 'investment_holdings',
    dateField: 'updatedAt',
    supportsDrillDown: false,
    isInvestmentRelated: true,
    defaultDimension: 'asset_type',
    defaultMetric: 'current_value',
    dimensions: [
      { key: 'asset_type', label: 'Asset Class', mongoPath: 'assetType', valueType: 'string' },
      { key: 'symbol', label: 'Symbol / Ticker', mongoPath: 'symbol', valueType: 'string' },
      { key: 'name', label: 'Holding Name', mongoPath: 'name', valueType: 'string' },
      { key: 'exchange', label: 'Exchange', mongoPath: 'exchange', valueType: 'string' },
      { key: 'currency', label: 'Currency', mongoPath: 'currency', valueType: 'string' },
      { key: 'account', label: 'Account', mongoPath: 'accountId', valueType: 'string', lookup: 'account' },
    ],
    metrics: [
      { key: 'invested_value', label: 'Invested Cost', mongoPath: 'investedValue', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS, isComputedExpr: 'holding_invested' },
      { key: 'current_value', label: 'Current Value', mongoPath: 'currentValue', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'pnl', label: 'Unrealized P&L', mongoPath: 'pnlMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'pnl_pct', label: 'P&L %', mongoPath: 'pnlPct', valueType: 'percent', allowedAggregations: ['avg', 'min', 'max', 'sum'] },
      { key: 'quantity', label: 'Units / Shares', mongoPath: 'quantity', valueType: 'number', allowedAggregations: ['sum', 'avg', 'min', 'max'] },
      { key: 'records', label: 'Holdings Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'asset_type', label: 'Asset Class', mongoPath: 'assetType', valueType: 'string', allowedOperators: ENUM_OPS },
      { key: 'symbol', label: 'Symbol', mongoPath: 'symbol', valueType: 'string', allowedOperators: STRING_OPS },
      { key: 'exchange', label: 'Exchange', mongoPath: 'exchange', valueType: 'string', allowedOperators: STRING_OPS },
    ],
  },
  net_worth: {
    id: 'net_worth',
    label: 'Assets & Net Worth History',
    description: 'Monthly net worth snapshots, assets, liabilities, and equity growth over time.',
    collection: 'net_worth_snapshots',
    dateField: 'date',
    supportsDrillDown: false,
    isInvestmentRelated: true,
    defaultDimension: 'month',
    defaultMetric: 'net_worth',
    dimensions: [
      ...buildTimeDimensions('date'),
      { key: 'month_key', label: 'Snapshot Month', mongoPath: 'monthKey', valueType: 'string' },
      { key: 'source', label: 'Snapshot Source', mongoPath: 'source', valueType: 'string' },
    ],
    metrics: [
      { key: 'net_worth', label: 'Net Worth', mongoPath: 'netWorthMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'total_assets', label: 'Total Assets', mongoPath: 'totalAssetsMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'total_liabilities', label: 'Total Liabilities', mongoPath: 'totalLiabilitiesMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'accounts_total', label: 'Cash & Accounts', mongoPath: 'breakdown.accountsMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'investments_total', label: 'Investments', mongoPath: 'breakdown.investmentsMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'physical_assets', label: 'Physical Assets', mongoPath: 'breakdown.physicalAssetsMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
    ],
    filters: [
      { key: 'source', label: 'Snapshot Source', mongoPath: 'source', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['cron', 'manual', 'backfill'] },
      { key: 'date', label: 'Snapshot Date', mongoPath: 'date', valueType: 'date', allowedOperators: DATE_OPS },
    ],
  },
  goals: {
    id: 'goals',
    label: 'Savings Goals',
    description: 'Target milestones, saved balances, monthly contributions, and completion percentages.',
    collection: 'financial_goals',
    dateField: 'deadline',
    supportsDrillDown: false,
    defaultDimension: 'name',
    defaultMetric: 'current_minor',
    dimensions: [
      ...buildTimeDimensions('deadline'),
      { key: 'name', label: 'Goal Name', mongoPath: 'name', valueType: 'string' },
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string' },
      { key: 'currency', label: 'Currency', mongoPath: 'currency', valueType: 'string' },
    ],
    metrics: [
      { key: 'current_minor', label: 'Saved Amount', mongoPath: 'currentMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'target_minor', label: 'Target Amount', mongoPath: 'targetMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'monthly_contribution', label: 'Monthly Contribution', mongoPath: 'monthlyContributionMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS },
      { key: 'remaining_minor', label: 'Remaining to Target', mongoPath: 'remainingMinor', valueType: 'money', allowedAggregations: ALL_MONEY_AGGS, isComputedExpr: 'goal_remaining' },
      { key: 'progress_pct', label: 'Progress %', mongoPath: 'progressPct', valueType: 'percent', allowedAggregations: ['avg', 'min', 'max', 'sum'], isComputedExpr: 'goal_progress_pct' },
      { key: 'records', label: 'Goal Count', mongoPath: '_id', valueType: 'count', allowedAggregations: COUNT_AGGS },
    ],
    filters: [
      { key: 'status', label: 'Status', mongoPath: 'status', valueType: 'string', allowedOperators: ENUM_OPS, enumValues: ['active', 'completed', 'paused'] },
      { key: 'name', label: 'Goal Name', mongoPath: 'name', valueType: 'string', allowedOperators: STRING_OPS },
    ],
  },
};

export interface ChartTypeMeta {
  id: InsightChartType;
  label: string;
  category: 'trend' | 'comparison' | 'distribution' | 'correlation' | 'flow' | 'matrix' | 'kpi' | 'tabular';
  description: string;
  minDimensions: number;
  maxDimensions: number;
  minMetrics: number;
  maxMetrics: number;
  supportsGroupBy: boolean;
  supportsDualAxis: boolean;
  supportsStacking: boolean;
  renderer: 'recharts' | 'svg' | 'table' | 'kpi';
}

export const CHART_TYPE_REGISTRY: Record<InsightChartType, ChartTypeMeta> = {
  line: {
    id: 'line',
    label: 'Line Chart',
    category: 'trend',
    description: 'Track continuous changes across time or ordered dimensions.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: true,
    supportsStacking: false,
    renderer: 'recharts',
  },
  area: {
    id: 'area',
    label: 'Area Chart',
    category: 'trend',
    description: 'Highlight magnitude and momentum over time with soft gradient fills.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  stacked_area: {
    id: 'stacked_area',
    label: 'Stacked Area',
    category: 'trend',
    description: 'Show cumulative totals and each series share over time.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: false,
    supportsStacking: true,
    renderer: 'recharts',
  },
  bar: {
    id: 'bar',
    label: 'Bar Chart',
    category: 'comparison',
    description: 'Compare values cleanly across categories or time periods.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  horizontal_bar: {
    id: 'horizontal_bar',
    label: 'Horizontal Bar',
    category: 'comparison',
    description: 'Ideal for ranked lists like Top 10 merchants or categories.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 4,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  grouped_bar: {
    id: 'grouped_bar',
    label: 'Grouped Bar',
    category: 'comparison',
    description: 'Compare two or more metrics side by side per category or period.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  stacked_bar: {
    id: 'stacked_bar',
    label: 'Stacked Bar',
    category: 'comparison',
    description: 'Display total volume while revealing part-to-whole composition.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: false,
    supportsStacking: true,
    renderer: 'recharts',
  },
  stacked_bar_100: {
    id: 'stacked_bar_100',
    label: '100% Stacked Bar',
    category: 'comparison',
    description: 'Normalize each bar to 100% to compare relative shares across buckets.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: true,
    supportsDualAxis: false,
    supportsStacking: true,
    renderer: 'recharts',
  },
  combo: {
    id: 'combo',
    label: 'Combo (Bar + Line)',
    category: 'comparison',
    description: 'Combine bar volume and line trend with optional left/right dual axes.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 2,
    maxMetrics: 6,
    supportsGroupBy: false,
    supportsDualAxis: true,
    supportsStacking: false,
    renderer: 'recharts',
  },
  pie: {
    id: 'pie',
    label: 'Pie Chart',
    category: 'distribution',
    description: 'Classic proportional breakdown for a single dimension and metric.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  donut: {
    id: 'donut',
    label: 'Donut Chart',
    category: 'distribution',
    description: 'Proportional ring with centered aggregate total and share labels.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  radar: {
    id: 'radar',
    label: 'Radar Chart',
    category: 'comparison',
    description: 'Compare multiple dimensions radially to spot balance or outliers.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 4,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  scatter: {
    id: 'scatter',
    label: 'Scatter Plot',
    category: 'correlation',
    description: 'Examine correlation between two numeric metrics across items.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 2,
    maxMetrics: 2,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  bubble: {
    id: 'bubble',
    label: 'Bubble Chart',
    category: 'correlation',
    description: 'Plot X, Y, and bubble size across three numeric metrics.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 3,
    maxMetrics: 3,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  treemap: {
    id: 'treemap',
    label: 'Treemap',
    category: 'distribution',
    description: 'Area-proportional tiles for dense category or portfolio allocations.',
    minDimensions: 1,
    maxDimensions: 2,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  funnel: {
    id: 'funnel',
    label: 'Funnel Chart',
    category: 'flow',
    description: 'Step-down progression from largest bucket to smallest.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'svg',
  },
  waterfall: {
    id: 'waterfall',
    label: 'Waterfall Chart',
    category: 'flow',
    description: 'Visualize positive inflows, negative outflows, and cumulative totals.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'svg',
  },
  gauge: {
    id: 'gauge',
    label: 'Gauge',
    category: 'kpi',
    description: 'Semi-circular meter measuring progress against a goal or limit.',
    minDimensions: 0,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 2,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'svg',
  },
  radial_progress: {
    id: 'radial_progress',
    label: 'Radial Progress',
    category: 'kpi',
    description: 'Concentric circular progress rings for goals or budget utilization.',
    minDimensions: 0,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 2,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  heatmap: {
    id: 'heatmap',
    label: 'Matrix Heatmap',
    category: 'matrix',
    description: 'Two-dimensional intensity grid (e.g. weekday × hour or month × category).',
    minDimensions: 2,
    maxDimensions: 2,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'svg',
  },
  calendar_heatmap: {
    id: 'calendar_heatmap',
    label: 'Calendar Heatmap',
    category: 'matrix',
    description: 'Daily calendar intensity tiles highlighting high-spend days.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'svg',
  },
  sankey: {
    id: 'sankey',
    label: 'Sankey Flow',
    category: 'flow',
    description: 'Flow ribbons connecting income sources to expense categories.',
    minDimensions: 2,
    maxDimensions: 2,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'svg',
  },
  sparkline: {
    id: 'sparkline',
    label: 'Sparkline',
    category: 'kpi',
    description: 'Compact minimalist trend line with headline value and delta.',
    minDimensions: 1,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 1,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'recharts',
  },
  kpi_card: {
    id: 'kpi_card',
    label: 'KPI Card',
    category: 'kpi',
    description: 'Headline metric with comparison delta, goal progress, and sparkline.',
    minDimensions: 0,
    maxDimensions: 1,
    minMetrics: 1,
    maxMetrics: 3,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'kpi',
  },
  table: {
    id: 'table',
    label: 'Data Table',
    category: 'tabular',
    description: 'Sortable, formatted tabular view with totals row and drill-down.',
    minDimensions: 1,
    maxDimensions: 3,
    minMetrics: 1,
    maxMetrics: 6,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'table',
  },
  pivot_table: {
    id: 'pivot_table',
    label: 'Pivot Table',
    category: 'tabular',
    description: 'Cross-tabulate row and column dimensions with row & column totals.',
    minDimensions: 2,
    maxDimensions: 2,
    minMetrics: 1,
    maxMetrics: 2,
    supportsGroupBy: false,
    supportsDualAxis: false,
    supportsStacking: false,
    renderer: 'table',
  },
};

export interface InsightTemplateConfig {
  id: string;
  name: string;
  description: string;
  category: 'cashflow' | 'spending' | 'wealth' | 'investments' | 'planning';
  definition: {
    name: string;
    description: string;
    source: InsightsDataSource;
    chartType: InsightChartType;
    dimensions: string[];
    metrics: Array<{
      id: string;
      field: string;
      aggregation: ChartMetricAggregation;
      label: string;
      axis?: 'left' | 'right';
      color?: string;
    }>;
    groupBy?: string | null;
    timeGrain: ChartTimeGrain;
    dateRange: {
      preset: ChartDatePreset;
    };
    filters: {
      logic: 'AND' | 'OR';
      conditions: Array<{
        field: string;
        operator: FilterOperator;
        value: string | number | boolean | string[];
      }>;
      groups: [];
    };
    sort: {
      field: string;
      direction: 'asc' | 'desc';
    };
    limit: number;
    comparison: ChartComparisonMode;
    calculatedFields: Array<{
      id: string;
      name: string;
      label: string;
      formula: string;
      format: ChartNumberFormat;
    }>;
    options: {
      stacked?: boolean;
      percentStacked?: boolean;
      smooth?: boolean;
      showLabels?: boolean;
      showLegend?: boolean;
      showGrid?: boolean;
      showTotals?: boolean;
      colorScheme: ChartColorScheme;
      numberFormat: ChartNumberFormat;
    };
    tags: string[];
  };
}

export const INSIGHTS_TEMPLATES: readonly InsightTemplateConfig[] = [
  {
    id: 'monthly-income-vs-expense',
    name: 'Monthly income vs expense',
    description: 'Side-by-side inflow and outflow bars across the last 6 months.',
    category: 'cashflow',
    definition: {
      name: 'Monthly Income vs Expense',
      description: 'Monthly inflow and outflow comparison for the past 6 months',
      source: 'transactions',
      chartType: 'grouped_bar',
      dimensions: ['month'],
      metrics: [
        { id: 'income', field: 'income', aggregation: 'sum', label: 'Income', color: '#22C55E', axis: 'left' },
        { id: 'expenses', field: 'expenses', aggregation: 'sum', label: 'Expenses', color: '#FB7185', axis: 'left' },
      ],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: '6m' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'month', direction: 'asc' },
      limit: 24,
      comparison: 'none',
      calculatedFields: [],
      options: { showLegend: true, showGrid: true, showTotals: true, colorScheme: 'aurora', numberFormat: 'currency' },
      tags: ['cashflow', 'monthly'],
    },
  },
  {
    id: 'spending-by-category',
    name: 'Spending by category',
    description: 'Proportional donut breakdown of current period expenses.',
    category: 'spending',
    definition: {
      name: 'Spending by Category',
      description: 'Expense share across categories',
      source: 'expenses',
      chartType: 'donut',
      dimensions: ['category'],
      metrics: [{ id: 'total_spend', field: 'amount', aggregation: 'sum', label: 'Total Spend' }],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'this_month' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'total_spend', direction: 'desc' },
      limit: 12,
      comparison: 'previous_period',
      calculatedFields: [],
      options: { showLegend: true, showLabels: true, showTotals: true, colorScheme: 'categorical', numberFormat: 'currency' },
      tags: ['spending', 'categories'],
    },
  },
  {
    id: 'top-10-merchants',
    name: 'Top 10 merchants',
    description: 'Horizontal bar leaderboard of your highest-spend merchants.',
    category: 'spending',
    definition: {
      name: 'Top 10 Merchants',
      description: 'Highest spending merchants in the last 3 months',
      source: 'expenses',
      chartType: 'horizontal_bar',
      dimensions: ['merchant'],
      metrics: [{ id: 'spend', field: 'amount', aggregation: 'sum', label: 'Spend', color: '#38BDF8' }],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: '3m' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'spend', direction: 'desc' },
      limit: 10,
      comparison: 'none',
      calculatedFields: [],
      options: { showLabels: true, showGrid: true, colorScheme: 'ocean', numberFormat: 'currency' },
      tags: ['merchants', 'spending'],
    },
  },
  {
    id: 'savings-rate-trend',
    name: 'Savings rate trend',
    description: 'Formula-driven monthly savings rate percentage with smooth trend line.',
    category: 'cashflow',
    definition: {
      name: 'Savings Rate Trend',
      description: 'Monthly savings rate calculated as (income - expenses) / income * 100',
      source: 'transactions',
      chartType: 'line',
      dimensions: ['month'],
      metrics: [
        { id: 'income', field: 'income', aggregation: 'sum', label: 'Income' },
        { id: 'expenses', field: 'expenses', aggregation: 'sum', label: 'Expenses' },
      ],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'last_12_months' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'month', direction: 'asc' },
      limit: 12,
      comparison: 'none',
      calculatedFields: [
        {
          id: 'savings_rate',
          name: 'savings_rate',
          label: 'Savings Rate (%)',
          formula: '(income - expenses) / income * 100',
          format: 'percent',
        },
      ],
      options: { smooth: true, showGrid: true, showLegend: true, colorScheme: 'emerald', numberFormat: 'percent' },
      tags: ['savings', 'formula'],
    },
  },
  {
    id: 'cash-flow-sankey',
    name: 'Cash flow Sankey',
    description: 'Flow ribbons tracing money from inflow/outflow types into categories.',
    category: 'cashflow',
    definition: {
      name: 'Cash Flow Sankey',
      description: 'How cash flows across income sources and expense categories',
      source: 'transactions',
      chartType: 'sankey',
      dimensions: ['flow_type', 'category'],
      metrics: [{ id: 'volume', field: 'amount', aggregation: 'sum', label: 'Flow Volume' }],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: '3m' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'volume', direction: 'desc' },
      limit: 20,
      comparison: 'none',
      calculatedFields: [],
      options: { showLabels: true, colorScheme: 'aurora', numberFormat: 'currency' },
      tags: ['sankey', 'cashflow'],
    },
  },
  {
    id: 'weekday-spending-heatmap',
    name: 'Weekday spending heatmap',
    description: 'Matrix heatmap revealing which weekdays and hours see peak spending.',
    category: 'spending',
    definition: {
      name: 'Weekday × Hour Spending Heatmap',
      description: 'Spending intensity across days of the week and hours of the day',
      source: 'expenses',
      chartType: 'heatmap',
      dimensions: ['weekday', 'hour'],
      metrics: [{ id: 'spend', field: 'amount', aggregation: 'sum', label: 'Spend' }],
      groupBy: null,
      timeGrain: 'day',
      dateRange: { preset: '3m' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'weekday', direction: 'asc' },
      limit: 200,
      comparison: 'none',
      calculatedFields: [],
      options: { showLegend: true, colorScheme: 'sunset', numberFormat: 'currency' },
      tags: ['heatmap', 'habits'],
    },
  },
  {
    id: 'net-worth-over-time',
    name: 'Net worth over time',
    description: 'Area trajectory of net worth, total assets, and liabilities.',
    category: 'wealth',
    definition: {
      name: 'Net Worth Over Time',
      description: 'Monthly net worth progression across snapshots',
      source: 'net_worth',
      chartType: 'area',
      dimensions: ['month'],
      metrics: [
        { id: 'net_worth', field: 'net_worth', aggregation: 'avg', label: 'Net Worth', color: '#38BDF8' },
        { id: 'total_assets', field: 'total_assets', aggregation: 'avg', label: 'Assets', color: '#22C55E' },
      ],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'last_12_months' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'month', direction: 'asc' },
      limit: 24,
      comparison: 'none',
      calculatedFields: [],
      options: { smooth: true, showGrid: true, showLegend: true, colorScheme: 'ocean', numberFormat: 'compact_currency' },
      tags: ['net-worth', 'wealth'],
    },
  },
  {
    id: 'investment-allocation',
    name: 'Investment allocation',
    description: 'Treemap of current portfolio market value by asset class.',
    category: 'investments',
    definition: {
      name: 'Investment Allocation',
      description: 'Portfolio market value grouped by asset class',
      source: 'investments',
      chartType: 'treemap',
      dimensions: ['asset_type'],
      metrics: [{ id: 'value', field: 'current_value', aggregation: 'sum', label: 'Current Value' }],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'all_time' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'value', direction: 'desc' },
      limit: 20,
      comparison: 'none',
      calculatedFields: [],
      options: { showLabels: true, colorScheme: 'aurora', numberFormat: 'compact_currency' },
      tags: ['investments', 'allocation'],
    },
  },
  {
    id: 'portfolio-pnl-by-holding',
    name: 'Portfolio P&L by holding',
    description: 'Bar chart comparing unrealized profit and loss per ticker.',
    category: 'investments',
    definition: {
      name: 'Portfolio P&L by Holding',
      description: 'Unrealized gain or loss across active investment holdings',
      source: 'investments',
      chartType: 'bar',
      dimensions: ['symbol'],
      metrics: [{ id: 'pnl', field: 'pnl', aggregation: 'sum', label: 'Unrealized P&L' }],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'all_time' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'pnl', direction: 'desc' },
      limit: 15,
      comparison: 'none',
      calculatedFields: [],
      options: { showGrid: true, showLabels: true, colorScheme: 'emerald', numberFormat: 'currency' },
      tags: ['investments', 'pnl'],
    },
  },
  {
    id: 'loans-outstanding-by-person',
    name: 'Loans outstanding by person',
    description: 'Horizontal bar breakdown of active loan principals per counterparty.',
    category: 'wealth',
    definition: {
      name: 'Loans Outstanding by Person',
      description: 'Active loan principal grouped by person or lender',
      source: 'loans',
      chartType: 'horizontal_bar',
      dimensions: ['counterparty'],
      metrics: [{ id: 'principal', field: 'principal', aggregation: 'sum', label: 'Principal' }],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'all_time' },
      filters: {
        logic: 'AND',
        conditions: [{ field: 'status', operator: 'in', value: ['active', 'partially_paid', 'overdue'] }],
        groups: [],
      },
      sort: { field: 'principal', direction: 'desc' },
      limit: 15,
      comparison: 'none',
      calculatedFields: [],
      options: { showGrid: true, showLabels: true, colorScheme: 'sunset', numberFormat: 'currency' },
      tags: ['loans', 'lending'],
    },
  },
  {
    id: 'budget-vs-actual',
    name: 'Budget vs actual',
    description: 'Grouped bar comparing monthly budget limits against actual category spend.',
    category: 'planning',
    definition: {
      name: 'Budget vs Actual',
      description: 'Monthly budget caps compared with actual spending by category',
      source: 'budgets',
      chartType: 'grouped_bar',
      dimensions: ['category'],
      metrics: [
        { id: 'budget', field: 'budget_amount', aggregation: 'sum', label: 'Budget', color: '#38BDF8' },
        { id: 'actual', field: 'actual_spent', aggregation: 'sum', label: 'Actual', color: '#F59E0B' },
      ],
      groupBy: null,
      timeGrain: 'month',
      dateRange: { preset: 'this_month' },
      filters: { logic: 'AND', conditions: [], groups: [] },
      sort: { field: 'actual', direction: 'desc' },
      limit: 12,
      comparison: 'none',
      calculatedFields: [],
      options: { showLegend: true, showGrid: true, colorScheme: 'ocean', numberFormat: 'currency' },
      tags: ['budgets', 'planning'],
    },
  },
  {
    id: 'subscription-cost-by-month',
    name: 'Subscription cost by month',
    description: 'Stacked bar showing active recurring bills and subscriptions by type.',
    category: 'planning',
    definition: {
      name: 'Subscription & Bill Cost by Type',
      description: 'Recurring bill obligations grouped by category type',
      source: 'bills',
      chartType: 'stacked_bar',
      dimensions: ['type'],
      metrics: [{ id: 'bill_amount', field: 'amount', aggregation: 'sum', label: 'Bill Amount' }],
      groupBy: 'frequency',
      timeGrain: 'month',
      dateRange: { preset: 'all_time' },
      filters: {
        logic: 'AND',
        conditions: [{ field: 'status', operator: 'eq', value: 'active' }],
        groups: [],
      },
      sort: { field: 'bill_amount', direction: 'desc' },
      limit: 12,
      comparison: 'none',
      calculatedFields: [],
      options: { stacked: true, showLegend: true, showGrid: true, colorScheme: 'aurora', numberFormat: 'currency' },
      tags: ['bills', 'subscriptions'],
    },
  },
];

export const BUILTIN_DASHBOARD_TABS = [
  {
    name: 'Overview',
    description: 'Complete financial command center',
  },
] as const;

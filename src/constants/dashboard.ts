export const DASHBOARD_RANGES = [
  'this_month',
  'last_month',
  '3m',
  '6m',
  'ytd',
  'custom',
] as const;

export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export const DASHBOARD_RANGE_LABELS: Record<DashboardRange, string> = {
  this_month: 'This Month',
  last_month: 'Last Month',
  '3m': '3M',
  '6m': '6M',
  ytd: 'YTD',
  custom: 'Custom',
};

export const DASHBOARD_WIDGET_IDS = [
  'kpi_summary',
  'income_vs_expense',
  'expense_by_category',
  'cash_flow',
  'spending_heatmap',
  'budget_progress',
  'accounts_overview',
  'investments_snapshot',
  'lending_snapshot',
  'group_expenses',
  'upcoming_bills',
  'recent_transactions',
  'ai_insights',
  'health_score',
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  desktopSpan: 4 | 5 | 6 | 7 | 8 | 12;
  tabletSpan: 1 | 2;
}

export const DASHBOARD_WIDGET_REGISTRY: Record<DashboardWidgetId, DashboardWidgetMeta> = {
  kpi_summary: {
    id: 'kpi_summary',
    title: 'Key Financial Metrics',
    description: 'Net worth, balances, income, expenses, savings, and savings rate',
    desktopSpan: 12,
    tabletSpan: 2,
  },
  income_vs_expense: {
    id: 'income_vs_expense',
    title: 'Income vs Expense',
    description: 'Monthly or daily inflow and outflow comparison',
    desktopSpan: 8,
    tabletSpan: 2,
  },
  expense_by_category: {
    id: 'expense_by_category',
    title: 'Expense by Category',
    description: 'Spending share across categories with center total',
    desktopSpan: 4,
    tabletSpan: 1,
  },
  cash_flow: {
    id: 'cash_flow',
    title: 'Cash Flow & Net Savings',
    description: 'Waterfall breakdown and net-savings trajectory',
    desktopSpan: 7,
    tabletSpan: 2,
  },
  health_score: {
    id: 'health_score',
    title: 'Financial Health Score',
    description: '0–100 composite score and driving financial factors',
    desktopSpan: 5,
    tabletSpan: 1,
  },
  ai_insights: {
    id: 'ai_insights',
    title: 'AI Financial Insights',
    description: 'Actionable observations and interactive AI Advisor',
    desktopSpan: 6,
    tabletSpan: 2,
  },
  budget_progress: {
    id: 'budget_progress',
    title: 'Budget Progress',
    description: 'Monthly budget rings and over-budget warnings',
    desktopSpan: 6,
    tabletSpan: 1,
  },
  spending_heatmap: {
    id: 'spending_heatmap',
    title: 'Spending Heatmap & Weekday Pattern',
    description: 'Daily calendar intensity and weekday spend rhythm',
    desktopSpan: 8,
    tabletSpan: 2,
  },
  upcoming_bills: {
    id: 'upcoming_bills',
    title: 'Upcoming (Next 30 Days)',
    description: 'Recurring bills, EMIs, and credit card due dates',
    desktopSpan: 4,
    tabletSpan: 1,
  },
  accounts_overview: {
    id: 'accounts_overview',
    title: 'Accounts & Net Worth Trend',
    description: 'Account balances carousel and 6-month net worth line',
    desktopSpan: 7,
    tabletSpan: 2,
  },
  investments_snapshot: {
    id: 'investments_snapshot',
    title: 'Investments Snapshot',
    description: 'Invested value, P&L %, top movers, and allocation donut',
    desktopSpan: 5,
    tabletSpan: 1,
  },
  lending_snapshot: {
    id: 'lending_snapshot',
    title: 'Lending & Loans',
    description: 'Receivables, payables, and overdue reminders',
    desktopSpan: 6,
    tabletSpan: 1,
  },
  group_expenses: {
    id: 'group_expenses',
    title: 'Group Expenses',
    description: 'Split balances you owe and owed to you',
    desktopSpan: 6,
    tabletSpan: 1,
  },
  recent_transactions: {
    id: 'recent_transactions',
    title: 'Recent Transactions',
    description: 'Latest 10 inflows, expenses, and transfers',
    desktopSpan: 12,
    tabletSpan: 2,
  },
};

export const DEFAULT_DASHBOARD_WIDGET_ORDER: readonly DashboardWidgetId[] = [
  'kpi_summary',
  'income_vs_expense',
  'expense_by_category',
  'cash_flow',
  'health_score',
  'ai_insights',
  'budget_progress',
  'spending_heatmap',
  'upcoming_bills',
  'accounts_overview',
  'investments_snapshot',
  'lending_snapshot',
  'group_expenses',
  'recent_transactions',
];

export const DASHBOARD_LIMITS = {
  RECENT_TRANSACTIONS_LIMIT: 10,
  UPCOMING_WINDOW_DAYS: 30,
  HEATMAP_LOOKBACK_DAYS: 91,
  MAX_ADVISOR_QUESTION_CHARS: 500,
  FINANCIAL_ADVICE_DISCLAIMER: 'Educational information, not financial advice.',
} as const;

export const DASHBOARD_CHART_COLORS = [
  '#38BDF8',
  '#22C55E',
  '#F59E0B',
  '#A78BFA',
  '#FB7185',
  '#2DD4BF',
  '#F97316',
  '#60A5FA',
] as const;

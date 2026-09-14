import { ROUTES, type AppRoute } from '@/constants/routes';
import type { MarketingIconName } from './landing';

export interface FeatureModuleDetail {
  id: string;
  index: string;
  title: string;
  tagline: string;
  description: string;
  icon: MarketingIconName;
  ctaLabel: string;
  ctaHref: AppRoute;
  benefits: readonly string[];
  previewMetricLabel: string;
  previewMetricValue: string;
  previewRows: readonly { label: string; value: string; tone?: 'gain' | 'loss' | 'neutral' }[];
}

export const FEATURE_MODULES: readonly FeatureModuleDetail[] = [
  {
    id: 'dashboard',
    index: '01',
    title: 'Command Center Dashboard',
    tagline: 'Net worth, savings velocity, and cash-flow health at a glance.',
    description:
      'Every widget streams inside its own Suspense boundary with matching shimmer skeletons, backed by Redis-cached aggregations that invalidate immediately on every write.',
    icon: 'layout-dashboard',
    ctaLabel: 'Start with your overview',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Real-time net worth across cash, banks, investments, credit cards, and receivables',
      'Configurable widget layout and date-range comparison against prior periods',
      'Live savings-rate indicator and upcoming recurring bill timeline',
    ],
    previewMetricLabel: 'Net Worth Snapshot',
    previewMetricValue: '₹28,46,500',
    previewRows: [
      { label: 'Liquid & Bank Balances', value: '₹9,56,300', tone: 'neutral' },
      { label: 'Investment Holdings', value: '₹18,90,200', tone: 'gain' },
      { label: 'Credit Card Utilization', value: '-₹48,200', tone: 'loss' },
    ],
  },
  {
    id: 'expenses-income',
    index: '02',
    title: 'Expenses, Income & Subscriptions',
    tagline: 'Fast transaction capture with smart categorization and recurring rules.',
    description:
      'Capture spending and earnings in minor units with tag filtering, merchant auto-categorization, receipt scanning, bulk edits, and automated recurring schedules.',
    icon: 'arrow-up-right',
    ctaLabel: 'Track cash flow cleanly',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Natural-language quick entry and receipt parsing to eliminate manual form fatigue',
      'Automatic subscription detector that surfaces creeping monthly renewals',
      'Full-text search, pagination, sorting, and bulk categorization',
    ],
    previewMetricLabel: 'Monthly Cash Flow',
    previewMetricValue: '+₹1,45,200 Net',
    previewRows: [
      { label: 'Total Income (3 sources)', value: '+₹2,65,000', tone: 'gain' },
      { label: 'Recurring Subscriptions (6)', value: '-₹6,490', tone: 'loss' },
      { label: 'Variable Living Expenses', value: '-₹1,13,310', tone: 'loss' },
    ],
  },
  {
    id: 'accounts',
    index: '03',
    title: 'Accounts & Atomic Transfers',
    tagline: 'Bank accounts, cash wallets, UPI, and credit cards in exact sync.',
    description:
      'Every deposit, withdrawal, and inter-account transfer executes inside a MongoDB transaction so balances stay mathematically sound across currencies.',
    icon: 'wallet',
    ctaLabel: 'Connect your accounts',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Integer minor-unit storage eliminates floating-point rounding bugs permanently',
      'Reconcile credit limits, billing cycles, and account reorder preferences',
      'Dedicated transfer ledger prevents double-counting moves as income or expense',
    ],
    previewMetricLabel: 'Active Accounts',
    previewMetricValue: '5 Accounts',
    previewRows: [
      { label: 'Primary Savings (INR)', value: '₹6,42,800', tone: 'neutral' },
      { label: 'Emergency FD / Liquid', value: '₹3,13,500', tone: 'gain' },
      { label: 'Rewards Credit Card', value: '-₹48,200', tone: 'loss' },
    ],
  },
  {
    id: 'budgets-goals',
    index: '04',
    title: 'Budgets & Financial Goals',
    tagline: 'Proactive category limits and milestone funding plans.',
    description:
      'Build realistic monthly budgets aligned to your salary cycle start day, get alerted before crossing limits, and earmark monthly savings toward long-term milestones.',
    icon: 'piggy-bank',
    ctaLabel: 'Plan your monthly budgets',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Visual pacing bars compare category spend against elapsed days in the month',
      'Automated threshold alerts via in-app notifications, email, and Web Push',
      'Track emergency fund runway, travel funds, and home down-payment goals',
    ],
    previewMetricLabel: 'Budget Adherence',
    previewMetricValue: '82% On Track',
    previewRows: [
      { label: 'Groceries & Dining', value: '₹18,400 / ₹24,000', tone: 'gain' },
      { label: 'Travel & Commute', value: '₹11,200 / ₹12,000', tone: 'loss' },
      { label: 'Emergency Goal (6 mo)', value: '86% Funded', tone: 'gain' },
    ],
  },
  {
    id: 'investments',
    index: '05',
    title: 'Investments & XIRR Analytics',
    tagline: 'Stocks, mutual funds, ETFs, crypto, and metals with live quotes.',
    description:
      'Record buy, sell, dividend, and SIP transactions to see accurate cost basis, realized/unrealized P&L, portfolio XIRR, and diversification ratios.',
    icon: 'trending-up',
    ctaLabel: 'Track your portfolio',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Unit-tested XIRR calculation across irregular SIP and lump-sum cash flows',
      'Automated price refresh cron job with Redis caching and loss-threshold alerts',
      'Asset class breakdown, watchlist tracking, and market news context',
    ],
    previewMetricLabel: 'Portfolio XIRR',
    previewMetricValue: '+16.4% p.a.',
    previewRows: [
      { label: 'Domestic Equity & Index', value: '+₹2,41,000', tone: 'gain' },
      { label: 'Mutual Fund SIPs', value: '+₹58,200', tone: 'gain' },
      { label: 'Sovereign Gold & Cash', value: '+₹13,200', tone: 'gain' },
    ],
  },
  {
    id: 'loans',
    index: '06',
    title: 'Loans, EMIs & Personal Lending',
    tagline: 'Never forget who owes you or how much interest remains.',
    description:
      'Manage both formal bank EMIs and informal lending with friends or family. Log partial repayments, view amortization interest split, and send polite email reminders.',
    icon: 'hand-coins',
    ctaLabel: 'Organize loans & receivables',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Separate receivables (lent) and payables (borrowed) with counterparty summaries',
      'Daily overdue check cron job notifies you before commitments slip',
      'Prepayment savings calculator shows exact months and interest saved',
    ],
    previewMetricLabel: 'Net Lending Position',
    previewMetricValue: '+₹65,000',
    previewRows: [
      { label: 'Receivables Active (2)', value: '+₹95,000', tone: 'gain' },
      { label: 'Active Personal Loan', value: '-₹30,000', tone: 'loss' },
      { label: 'Overdue Items', value: '0 Overdue', tone: 'neutral' },
    ],
  },
  {
    id: 'groups',
    index: '07',
    title: 'Group Expense Splitting',
    tagline: 'Fair splits for roommates, trips, and family households.',
    description:
      'Create shared groups, invite collaborators by email, split expenses equally or by exact shares, and minimize the number of bank transfers required to settle up.',
    icon: 'users',
    ctaLabel: 'Split bills cleanly',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Equal, exact amount, percentage, and unit-share split calculators',
      'Debt simplification algorithm reduces multi-person IOUs to minimum transfers',
      'Atomic settlement recording updates your personal accounts automatically',
    ],
    previewMetricLabel: 'Active Groups',
    previewMetricValue: '3 Groups',
    previewRows: [
      { label: 'Apartment Shared Bills', value: '+₹4,200 owed to you', tone: 'gain' },
      { label: 'Himachal Road Trip', value: 'Settled', tone: 'neutral' },
      { label: 'Family Utilities', value: '-₹1,850 you owe', tone: 'loss' },
    ],
  },
  {
    id: 'ai-advisor',
    index: '08',
    title: 'AI Financial Advisor & Simulator',
    tagline: 'Multi-provider AI grounded strictly in your real database figures.',
    description:
      'Chat with your financial data without risking invented numbers or leaked PII. FinFlow computes aggregates server-side and routes across Gemini, Grok, and NVIDIA NIM seamlessly.',
    icon: 'sparkles',
    ctaLabel: 'Try the AI advisor',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'PII scrubbing strips names, emails, phone numbers, and account numbers prior to AI calls',
      'What-if simulator for SIP compounding, emergency runway, and loan prepayments',
      'Every investment insight carries clear educational framing — never unsolicited advice',
    ],
    previewMetricLabel: 'Financial Health Score',
    previewMetricValue: '84 / 100',
    previewRows: [
      { label: 'Savings Rate Band', value: 'Strong (54.8%)', tone: 'gain' },
      { label: 'Emergency Runway', value: '6.4 months', tone: 'gain' },
      { label: 'Advisor Mode', value: 'PII-Stripped', tone: 'neutral' },
    ],
  },
  {
    id: 'documents',
    index: '09',
    title: 'Financial Document Vault',
    tagline: 'Policies, tax returns, receipts, and statements organized by expiry.',
    description:
      'Upload PDFs, images, spreadsheets, and agreements up to 10 MB with magic-byte validation, link files to accounts or loans, preview inline, and receive expiry reminders by email.',
    icon: 'folder-lock',
    ctaLabel: 'Organize your vault',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Signed download URLs keep files private and scoped to your user session',
      'Inline PDF and image preview drawer without leaving your workflow',
      'Automated renewal reminders for insurance policies, leases, and tax filings',
    ],
    previewMetricLabel: 'Vault Records',
    previewMetricValue: '18 Documents',
    previewRows: [
      { label: 'Health Insurance Policy', value: 'Renews in 42 days', tone: 'neutral' },
      { label: 'FY 25–26 Tax Return', value: 'Verified PDF', tone: 'gain' },
      { label: 'Max Upload Guard', value: '10 MB · Magic-Byte', tone: 'neutral' },
    ],
  },
  {
    id: 'sheets-import-export',
    index: '10',
    title: 'Google Sheets Sync & Excel Pipelines',
    tagline: 'Own your data in portable spreadsheets anytime.',
    description:
      'Import historical workbooks with row-level error reports, export multi-sheet Excel or CSV backups, or sync all nine FinFlow modules into one formatted Google Spreadsheet.',
    icon: 'file-spreadsheet',
    ctaLabel: 'Connect Google Sheets',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Least-privilege OAuth scopes (spreadsheets + drive.file) with AES-256-GCM token storage',
      'Auto-formatted headers, currency formats, summary formulas, and chart tab',
      'Optional daily scheduled sync plus manual Sync Now with progress feedback',
    ],
    previewMetricLabel: 'Synced Workbook Tabs',
    previewMetricValue: '9 Live Tabs',
    previewRows: [
      { label: 'Duplicate Prevention', value: 'Clear & Batch Replace', tone: 'gain' },
      { label: 'Batch Chunk Size', value: '5,000 rows / batch', tone: 'neutral' },
      { label: 'Export Formats', value: 'XLSX · CSV · Sheets', tone: 'neutral' },
    ],
  },
  {
    id: 'pwa-offline',
    index: '11',
    title: 'Offline-First Mobile PWA',
    tagline: 'Native-speed capture from your home screen with Background Sync.',
    description:
      'Install FinFlow on iOS, Android, or desktop without app-store bloat. Queue expenses and income offline in IndexedDB and let the service worker replay them cleanly online.',
    icon: 'smartphone',
    ctaLabel: 'Install on your device',
    ctaHref: ROUTES.SIGNUP,
    benefits: [
      'Home-screen quick shortcuts for Add Expense, Add Income, and Scan Receipt',
      'App-shell precaching, stale-while-revalidate GET caching, and update toasts',
      'VAPID Web Push notifications with customizable quiet hours',
    ],
    previewMetricLabel: 'Offline Queue Engine',
    previewMetricValue: 'IndexedDB + Sync',
    previewRows: [
      { label: 'Touch Target Baseline', value: '44px Mobile Minimum', tone: 'gain' },
      { label: 'Offline Entry Capture', value: 'Income & Expense', tone: 'gain' },
      { label: 'Keyboard Palette', value: 'Ctrl/Cmd + K', tone: 'neutral' },
    ],
  },
] as const;

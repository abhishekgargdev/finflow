import type { IllustrationKey } from '@/components/illustrations/types';
import { ROUTES, type AppRoute } from '@/constants/routes';

export type MarketingIconName =
  | 'layout-dashboard'
  | 'arrow-up-right'
  | 'arrow-down-left'
  | 'wallet'
  | 'piggy-bank'
  | 'trending-up'
  | 'hand-coins'
  | 'users'
  | 'sparkles'
  | 'file-spreadsheet'
  | 'folder-lock'
  | 'smartphone'
  | 'shield-check'
  | 'lock'
  | 'key-round'
  | 'database'
  | 'refresh-cw';

export interface StatStripItem {
  value: string;
  label: string;
  note: string;
}

export interface ModuleFeatureCardItem {
  id: string;
  index: string;
  title: string;
  summary: string;
  highlight: string;
  icon: MarketingIconName;
  illustration: IllustrationKey;
  href: AppRoute;
  spanWide?: boolean;
}

export interface StepItem {
  step: string;
  title: string;
  description: string;
  detail: string;
  metric: string;
  illustration: IllustrationKey;
}

export interface TestimonialItem {
  quote: string;
  name: string;
  role: string;
  organization: string;
  outcome: string;
}

export const HERO_CONTENT = {
  kicker: 'Personal Finance PWA · Multi-Currency · Offline Ready',
  headline: 'Every account, budget, loan, and investment in one private ledger.',
  subheadline:
    'FinFlow replaces scattered spreadsheets with integer-accurate balances, live portfolio XIRR tracking, Google Sheets sync, and an AI advisor grounded strictly in your real numbers.',
  primaryCta: { label: 'Get started free', href: ROUTES.SIGNUP },
  secondaryCta: { label: 'See features', href: ROUTES.FEATURES },
  trustNotes: [
    'Integer minor-unit accounting',
    'ACID balance transactions',
    'Works offline on mobile',
  ],
  mockDashboard: {
    netWorth: '₹28,46,500',
    netWorthChange: '+14.2% YoY',
    savingsRate: '54.8%',
    monthlyIncome: '₹2,65,000',
    monthlyExpenses: '₹1,19,800',
    portfolioXirr: '+16.4% XIRR',
    accounts: [
      { name: 'HDFC Salary', balance: '₹6,42,800', kind: 'Bank' },
      { name: 'Nifty 50 & Equity', balance: '₹18,90,200', kind: 'Portfolio' },
      { name: 'Emergency Reserve', balance: '₹3,13,500', kind: 'Liquid' },
    ],
    recentActivity: [
      { label: 'Mutual Fund SIP — Index Direct', amount: '-₹25,000', type: 'neutral' as const },
      { label: 'Monthly Salary Credit', amount: '+₹2,65,000', type: 'gain' as const },
      { label: 'Goa Trip Group Settlement', amount: '+₹8,450', type: 'gain' as const },
      { label: 'Electricity & Fiber Utilities', amount: '-₹4,620', type: 'loss' as const },
    ],
  },
} as const;

export const STATS_STRIP: readonly StatStripItem[] = [
  {
    value: '11 Modules',
    label: 'Unified finance workspace',
    note: 'Cash flow, budgets, investments, loans, groups, documents & AI',
  },
  {
    value: '0.00 Drift',
    label: 'Integer minor-unit ledger',
    note: 'Exact paise/cent storage with transactional balance updates',
  },
  {
    value: 'Zero Drift',
    label: 'Atomic ACID ledger',
    note: 'Multi-document MongoDB transactions keep balances synchronized',
  },
  {
    value: 'Offline PWA',
    label: 'IndexedDB sync queue',
    note: 'Capture expenses offline and sync automatically when online',
  },
] as const;

export const MODULE_GRID_ITEMS: readonly ModuleFeatureCardItem[] = [
  {
    id: 'dashboard',
    index: '01',
    title: 'Command Center Dashboard',
    summary:
      'Net worth, cash-flow runway, savings rate, and customizable widgets streamed independently with zero layout shift.',
    highlight: 'Redis-cached summaries · Real-time invalidation',
    icon: 'layout-dashboard',
    illustration: 'heroDashboard',
    href: ROUTES.FEATURES,
    spanWide: true,
  },
  {
    id: 'expenses-income',
    index: '02',
    title: 'Expenses & Income Capture',
    summary:
      'Log cash flow in seconds with smart merchant categorization, recurring automation, receipt parsing, and subscription detection.',
    highlight: 'Offline IndexedDB queue · Background Sync',
    icon: 'arrow-up-right',
    illustration: 'expense',
    href: ROUTES.FEATURES,
  },
  {
    id: 'accounts',
    index: '03',
    title: 'Multi-Account Transfers',
    summary:
      'Track bank accounts, cash wallets, credit cards, and UPI balances with atomic double-entry transfers.',
    highlight: 'INR default · Multi-currency support',
    icon: 'wallet',
    illustration: 'wallet',
    href: ROUTES.FEATURES,
  },
  {
    id: 'budgets',
    index: '04',
    title: 'Budgets & Savings Goals',
    summary:
      'Set category envelopes with rollover rules, burn-rate alerts at 80% and 100%, and milestone goal trackers.',
    highlight: 'Automated email & push warnings',
    icon: 'piggy-bank',
    illustration: 'goalTarget',
    href: ROUTES.FEATURES,
  },
  {
    id: 'investments',
    index: '05',
    title: 'Investments & Portfolio XIRR',
    summary:
      'Monitor stocks, mutual funds, ETFs, crypto, and gold with real-time quotes, realized/unrealized P&L, and SIP reminders.',
    highlight: 'Pure-function XIRR · Allocation charts',
    icon: 'trending-up',
    illustration: 'investmentGrowth',
    href: ROUTES.FEATURES,
    spanWide: true,
  },
  {
    id: 'loans',
    index: '06',
    title: 'Lending & EMI Tracker',
    summary:
      'Track money lent to friends or institutional loans with amortization schedules, partial payments, and overdue reminders.',
    highlight: 'Principal vs. interest breakdown',
    icon: 'hand-coins',
    illustration: 'lendingHandshake',
    href: ROUTES.FEATURES,
  },
  {
    id: 'groups',
    index: '07',
    title: 'Group Expense Splitting',
    summary:
      'Split rent, trips, and household bills by equal, exact, percentage, or shares with debt-simplification settlements.',
    highlight: 'Invite links · 1-click settlement reminders',
    icon: 'users',
    illustration: 'groupSplit',
    href: ROUTES.FEATURES,
  },
  {
    id: 'advisor',
    index: '08',
    title: 'AI Financial Advisor',
    summary:
      'Ask natural-language questions over your actual database totals, run what-if SIP/prepayment simulations, and review weekly insights.',
    highlight: 'PII-stripped · Never invents numbers',
    icon: 'sparkles',
    illustration: 'aiOrb',
    href: ROUTES.FEATURES,
  },
  {
    id: 'documents',
    index: '09',
    title: 'Encrypted Document Vault',
    summary:
      'Store bank statements, insurance policies, tax returns, and agreements with inline PDF/image previews and expiry alerts.',
    highlight: 'Signed download URLs · 10 MB verified uploads',
    icon: 'folder-lock',
    illustration: 'documents',
    href: ROUTES.FEATURES,
  },
  {
    id: 'sync',
    index: '10',
    title: 'Excel Import & Google Sheets Sync',
    summary:
      'Import legacy workbooks with row-level validation, export clean Excel/CSV archives, or sync continuously to one structured Google Sheet.',
    highlight: '9 formatted tabs · Summary formulas & chart',
    icon: 'file-spreadsheet',
    illustration: 'reports',
    href: ROUTES.FEATURES,
  },
] as const;

export const HOW_IT_WORKS_STEPS: readonly StepItem[] = [
  {
    step: '01',
    title: 'Set up accounts and import history in minutes',
    description:
      'Sign up with email or Google. FinFlow seeds default categories and a Cash account immediately, and lets you import existing CSV or Excel statements with automated validation.',
    detail:
      'Supports multi-currency accounts, custom salary month start days, and Indian lakh/crore or international number formatting.',
    metric: 'Under 3 minutes to first balance sheet',
    illustration: 'bank',
  },
  {
    step: '02',
    title: 'Capture daily activity online or offline',
    description:
      'Add expenses, income, transfers, group splits, and SIP purchases from desktop or the installable mobile PWA. Offline entries queue safely in IndexedDB and sync automatically.',
    detail:
      'Every balance change runs inside a MongoDB transaction with integer minor-unit precision so totals never drift.',
    metric: 'Zero floating-point rounding drift',
    illustration: 'mobilePwaPhone',
  },
  {
    step: '03',
    title: 'Review AI insights, XIRR, and Google Sheets snapshots',
    description:
      'Monitor your financial health score, run loan prepayment or SIP simulations, receive renewal and budget alerts, and mirror all nine modules to your private Google Spreadsheet.',
    detail:
      'Your data stays strictly yours — export everything or revoke third-party access in one click.',
    metric: 'Full data portability anytime',
    illustration: 'insightsChart',
  },
] as const;

export const AI_SHOWCASE = {
  kicker: 'Grounded AI Financial Intelligence',
  title: 'Answers built strictly from your ledger — never hallucinated figures.',
  description:
    'FinFlow aggregates your real cash flow, debt, budgets, and portfolio metrics server-side, strips personally identifiable information, and routes requests across resilient AI providers (Gemini key rotation, Grok, and NVIDIA NIM) with transparent educational guidance.',
  disclaimer: 'Educational information, not financial advice.',
  capabilities: [
    'Monthly Financial Health Score (0–100) across savings rate, debt load, emergency runway, and concentration',
    'Interactive what-if simulator for monthly SIP compounding, lump-sum deployment, and loan prepayment savings',
    'Automated weekly anomaly detection for subscription creep and budget overruns',
    'Zero PII sent to model providers — names, emails, and account numbers are redacted before inference',
  ],
  sampleExchange: {
    question:
      'If I put ₹15,000 extra toward my 11.5% personal loan vs. an index SIP, how much interest do I save?',
    answer:
      'Based on your active loan ledger (₹3,40,000 principal at 11.5% APR, 24 months left), adding ₹15,000/month cuts repayment time by 10 months and saves roughly ₹19,420 in guaranteed interest while keeping your emergency runway above 6.2 months.',
  },
} as const;

export const INVESTMENTS_SHOWCASE = {
  kicker: 'Portfolio & Wealth Analytics',
  title: 'Track stocks, mutual funds, ETFs, crypto, and gold with true XIRR.',
  description:
    'Stop guessing whether your SIPs beat inflation. FinFlow calculates time-weighted cash-flow XIRR, realized and unrealized P&L, asset allocation drift, and downside price alerts in one consolidated view.',
  metrics: [
    { label: 'Portfolio Value', value: '₹18,90,200', delta: '+₹3,12,400 unrealized' },
    { label: 'Annualized XIRR', value: '16.4%', delta: 'Across 42 cash flows' },
    { label: 'Allocation Split', value: '62 / 24 / 14', delta: 'Equity · Funds · Gold' },
  ],
  highlights: [
    'Pure-function Newton-Raphson XIRR engine backed by automated unit tests',
    'Scheduled price refresh cron jobs with Redis quote caching',
    'Watchlist tracking, SIP due reminders, and custom loss-threshold email alerts',
  ],
} as const;

export const SHEETS_SHOWCASE = {
  kicker: 'Spreadsheets Without Manual Copy-Paste',
  title: 'One-click Google Sheets sync and structured Excel import/export.',
  description:
    'Connect your Google account once using least-privilege Sheets and Drive File scopes. FinFlow creates a single formatted workbook named "FinFlow Data" with nine live module tabs, frozen bold headers, currency formats, and a Summary dashboard tab with formulas and a chart.',
  tabs: [
    'Summary',
    'Income',
    'Expenses',
    'Accounts',
    'Categories',
    'Loans',
    'Investments',
    'Group Expenses',
    'Budgets',
  ],
  guarantees: [
    'AES-256-GCM encrypted OAuth refresh tokens stored at rest',
    'Idempotent tab replacement in 5,000-row batches — never duplicates rows',
    'Optional automatic daily sync plus one-click Disconnect and instant Excel/CSV export',
  ],
} as const;

export const SECURITY_SECTION = {
  kicker: 'Security & Privacy by Architecture',
  title: 'Engineered to keep financial data private, verifiable, and strictly scoped.',
  description:
    'Every database query is scoped to your verified server session — never trusting a client-supplied user ID. Sensitive tokens are encrypted at rest and every mutating route enforces validation, CSRF protection, and sliding-window rate limits.',
  pillars: [
    {
      icon: 'shield-check' as MarketingIconName,
      title: 'HttpOnly Sessions & 2FA',
      detail:
        'Rotating refresh sessions, bcrypt password hashing, sliding lockout windows, and optional TOTP two-factor authentication.',
    },
    {
      icon: 'lock' as MarketingIconName,
      title: 'AES-256-GCM Token Vault',
      detail:
        'Third-party Google OAuth tokens and TOTP secrets are encrypted with authenticated AES-256-GCM before hitting storage.',
    },
    {
      icon: 'database' as MarketingIconName,
      title: 'ACID & Soft-Delete Ledgers',
      detail:
        'Balance mutations execute inside MongoDB transactions, and financial records support soft deletion with auditability.',
    },
    {
      icon: 'key-round' as MarketingIconName,
      title: 'Strict Input & Header Hardening',
      detail:
        'Zod validation on every endpoint, NoSQL operator blocking, CSP & HSTS headers, and PII-redacted structured logs.',
    },
  ],
} as const;

export const PWA_SECTION = {
  kicker: 'Installable Progressive Web App',
  title: 'Install FinFlow on your phone. Log expenses even without signal.',
  description:
    'Add FinFlow directly to your iOS or Android home screen for full-screen standalone speed, instant Add Expense and Scan Receipt shortcuts, and an IndexedDB offline queue that syncs automatically the moment connectivity returns.',
  highlights: [
    'Standalone home-screen app with maskable icons and dark splash theme',
    'App-shell caching with stale-while-revalidate data and offline queue indicator',
    'Optional Web Push alerts for budget limits, due loans, and document renewals',
  ],
} as const;

// Replace with verified customer quotes post-launch if desired.
export const TESTIMONIALS: readonly TestimonialItem[] = [
  {
    quote:
      'Unifies bank accounts, credit card limits, SIPs, and category budgets into a single integer-accurate ledger backed by live Google Sheets synchronization.',
    name: 'Personal & Household Ledgers',
    role: 'Core Accounting',
    organization: 'Accounts · Budgets · Google Sheets',
    outcome: 'Consolidated accounts & live XIRR in one view',
  },
  {
    quote:
      'Log daily spending in seconds from any mobile home screen—even offline on flights or commutes—with automatic background sync and receipt storage.',
    name: 'Offline-First Mobile Capture',
    role: 'Progressive Web App',
    organization: 'Service Worker · IndexedDB Queue',
    outcome: 'Zero-connectivity expense entry with instant sync',
  },
  {
    quote:
      'Track shared trip splits with minimum-transfer settlement graphs, personal loans with EMI schedules, and encrypted document renewals under one roof.',
    name: 'Shared Finances & Vault',
    role: 'Collaboration & Security',
    organization: 'Groups · Lending · Document Vault',
    outcome: 'Simplified settlements & automated expiry alerts',
  },
] as const;

export const FINAL_CTA = {
  title: 'Build a calmer, clearer relationship with your money.',
  description:
    'Create your private FinFlow workspace in under a minute. Start free with full multi-account tracking, budgets, investments, and offline PWA capture.',
  primaryCta: { label: 'Create free workspace', href: ROUTES.SIGNUP },
  secondaryCta: { label: 'Explore security architecture', href: ROUTES.SECURITY },
} as const;

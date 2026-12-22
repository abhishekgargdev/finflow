import type { AccountType } from '@/constants/accounts';
import type { CategoryIconKey, CategoryTone } from '@/constants/categories';
import { ROUTES, type AppRoute } from '@/constants/routes';

export const ONBOARDING_TOTAL_STEPS = 8;

export const ONBOARDING_BUDGET_STYLES = ['50_30_20', 'zero_based', 'custom'] as const;
export type OnboardingBudgetStyle = (typeof ONBOARDING_BUDGET_STYLES)[number];

export interface OnboardingStepMeta {
  step: number;
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  optional?: boolean;
}

export const ONBOARDING_STEPS: readonly OnboardingStepMeta[] = [
  {
    step: 1,
    id: 'welcome',
    title: 'Welcome & Regional Setup',
    shortTitle: 'Welcome',
    description: 'Set your base currency and timezone so every figure and date feels native.',
  },
  {
    step: 2,
    id: 'accounts',
    title: 'Add Your Accounts',
    shortTitle: 'Accounts',
    description: 'Start with your primary bank, cash, wallet, or credit card opening balances.',
  },
  {
    step: 3,
    id: 'categories',
    title: 'Pick & Customize Categories',
    shortTitle: 'Categories',
    description: 'Choose the spending categories you use most and add any custom ones.',
  },
  {
    step: 4,
    id: 'budget',
    title: 'Monthly Income & Budget Style',
    shortTitle: 'Budget',
    description: 'Pick 50/30/20, Zero-Based, or Custom caps based on your monthly income.',
  },
  {
    step: 5,
    id: 'goal',
    title: 'Set Your First Savings Goal',
    shortTitle: 'Goal',
    description: 'Give your savings a clear target—an emergency fund, trip, or down payment.',
  },
  {
    step: 6,
    id: 'notifications',
    title: 'Notifications & App Install',
    shortTitle: 'Alerts & App',
    description: 'Enable helpful reminders and install FinFlow on your phone or desktop.',
    optional: true,
  },
  {
    step: 7,
    id: 'import_or_demo',
    title: 'Import Data or Try Demo Mode',
    shortTitle: 'Data',
    description: 'Bring in an existing Excel/CSV sheet or load labelled sample data to explore.',
    optional: true,
  },
  {
    step: 8,
    id: 'done',
    title: 'You Are Ready to Roll',
    shortTitle: 'Done',
    description: 'Your personal finance workspace is configured and ready.',
  },
] as const;

export interface StarterAccountTemplate {
  key: string;
  name: string;
  type: AccountType;
  bankName: string;
  icon: CategoryIconKey;
  color: CategoryTone;
  defaultBalanceMinor: number;
  creditLimitMinor?: number;
}

export const STARTER_ACCOUNT_TEMPLATES: readonly StarterAccountTemplate[] = [
  {
    key: 'primary_bank',
    name: 'Primary Savings Bank',
    type: 'bank',
    bankName: 'HDFC Bank',
    icon: 'landmark',
    color: 'sky',
    defaultBalanceMinor: 5000000, // 50,000.00
  },
  {
    key: 'cash_wallet',
    name: 'Cash on Hand',
    type: 'cash',
    bankName: '',
    icon: 'wallet',
    color: 'emerald',
    defaultBalanceMinor: 500000, // 5,000.00
  },
  {
    key: 'upi_wallet',
    name: 'Digital Wallet / UPI',
    type: 'wallet',
    bankName: 'UPI Wallet',
    icon: 'credit-card',
    color: 'violet',
    defaultBalanceMinor: 250000, // 2,500.00
  },
  {
    key: 'credit_card',
    name: 'Primary Credit Card',
    type: 'credit_card',
    bankName: 'ICICI Bank',
    icon: 'credit-card',
    color: 'amber',
    defaultBalanceMinor: 0,
    creditLimitMinor: 15000000, // 1,50,000.00
  },
] as const;

export interface StarterCategoryOption {
  name: string;
  type: 'expense' | 'income';
  icon: CategoryIconKey;
  color: CategoryTone;
  bucket: 'needs' | 'wants' | 'savings' | 'income';
}

export const STARTER_CATEGORY_OPTIONS: readonly StarterCategoryOption[] = [
  { name: 'Rent & Housing', type: 'expense', icon: 'home', color: 'sky', bucket: 'needs' },
  { name: 'Groceries', type: 'expense', icon: 'shopping-cart', color: 'emerald', bucket: 'needs' },
  { name: 'Utilities & Bills', type: 'expense', icon: 'zap', color: 'amber', bucket: 'needs' },
  { name: 'Transport & Fuel', type: 'expense', icon: 'car', color: 'cyan', bucket: 'needs' },
  {
    name: 'Health & Medical',
    type: 'expense',
    icon: 'heart-pulse',
    color: 'rose',
    bucket: 'needs',
  },
  { name: 'Food & Dining', type: 'expense', icon: 'utensils', color: 'orange', bucket: 'wants' },
  { name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: 'pink', bucket: 'wants' },
  { name: 'Subscriptions', type: 'expense', icon: 'repeat', color: 'violet', bucket: 'wants' },
  { name: 'Travel & Leisure', type: 'expense', icon: 'plane', color: 'indigo', bucket: 'wants' },
  { name: 'Education', type: 'expense', icon: 'graduation-cap', color: 'sky', bucket: 'needs' },
  { name: 'Personal Care', type: 'expense', icon: 'heart-pulse', color: 'teal', bucket: 'wants' },
  { name: 'Salary', type: 'income', icon: 'briefcase', color: 'emerald', bucket: 'income' },
  { name: 'Freelance', type: 'income', icon: 'laptop', color: 'sky', bucket: 'income' },
  {
    name: 'Investments & Dividends',
    type: 'income',
    icon: 'trending-up',
    color: 'violet',
    bucket: 'income',
  },
] as const;

export interface BudgetStyleOption {
  id: OnboardingBudgetStyle;
  label: string;
  tagline: string;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
}

export const BUDGET_STYLE_OPTIONS: readonly BudgetStyleOption[] = [
  {
    id: '50_30_20',
    label: '50 / 30 / 20 Rule',
    tagline: '50% essentials, 30% lifestyle & wants, 20% savings and investments.',
    needsPct: 50,
    wantsPct: 30,
    savingsPct: 20,
  },
  {
    id: 'zero_based',
    label: 'Zero-Based Budget',
    tagline: 'Assign every rupee a deliberate job: 55% essentials, 15% flexible, 30% goals.',
    needsPct: 55,
    wantsPct: 15,
    savingsPct: 30,
  },
  {
    id: 'custom',
    label: 'Custom Caps',
    tagline: 'Dial in your own Needs, Wants, and Savings split to match your life.',
    needsPct: 50,
    wantsPct: 25,
    savingsPct: 25,
  },
] as const;

export const GETTING_STARTED_ITEMS = [
  {
    id: 'add_account',
    title: 'Add an account',
    description: 'Track balances across bank, cash, wallet, or credit cards.',
    href: ROUTES.ACCOUNTS as AppRoute,
    actionLabel: 'Add account',
  },
  {
    id: 'add_expense',
    title: 'Log your first expense',
    description: 'Capture a spend manually, via AI smart-add, or offline.',
    href: ROUTES.EXPENSES as AppRoute,
    actionLabel: 'Add expense',
  },
  {
    id: 'set_budget',
    title: 'Set a monthly budget',
    description: 'Get automatic 80% and 100% spend threshold alerts.',
    href: ROUTES.BUDGETS as AppRoute,
    actionLabel: 'Set budget',
  },
  {
    id: 'add_goal',
    title: 'Create a savings goal',
    description: 'Track progress toward an emergency fund or milestone.',
    href: ROUTES.AI_ADVISOR as AppRoute,
    actionLabel: 'Add goal',
  },
  {
    id: 'try_ai_advisor',
    title: 'Try the AI Advisor',
    description: 'Ask a grounded question about your cash flow or run a What-If scenario.',
    href: ROUTES.AI_ADVISOR as AppRoute,
    actionLabel: 'Open advisor',
  },
  {
    id: 'create_custom_chart',
    title: 'Create your first custom chart',
    description:
      'Design a custom graph or KPI card in Insights Studio and pin it to your dashboard.',
    href: ROUTES.INSIGHTS_NEW as AppRoute,
    actionLabel: 'Open Studio',
  },
  {
    id: 'connect_google_sheets',
    title: 'Connect Google Sheets',
    description: 'Sync all modules into one live formatted spreadsheet anytime.',
    href: `${ROUTES.SETTINGS}?tab=integrations`,
    actionLabel: 'Connect Sheets',
  },
] as const;

export type GettingStartedItemId = (typeof GETTING_STARTED_ITEMS)[number]['id'];

export interface ProductTourStep {
  id: string;
  targetSelector: string;
  title: string;
  description: string;
  placement: 'right' | 'bottom' | 'left' | 'top';
}

export const PRODUCT_TOUR_STEPS: readonly ProductTourStep[] = [
  {
    id: 'tour-sidebar',
    targetSelector: '[data-tour="sidebar-nav"]',
    title: 'All finance modules in one sidebar',
    description:
      'Switch effortlessly between your Dashboard, Expenses, Income, Accounts, Budgets, Groups, Loans, Investments, AI Advisor, and Document Vault.',
    placement: 'right',
  },
  {
    id: 'tour-quick-add',
    targetSelector: '[data-tour="quick-add"]',
    title: 'Capture expenses & income in seconds',
    description:
      'Use New Transaction (or Alt+E / Alt+I) to log cash flow immediately—even while offline via FinFlow’s IndexedDB sync queue.',
    placement: 'right',
  },
  {
    id: 'tour-command-palette',
    targetSelector: '[data-tour="command-palette"]',
    title: 'Jump anywhere with Ctrl+K / ⌘K',
    description:
      'Open the Command Palette to search pages, scan receipts, switch themes, install the PWA, or sync offline entries without leaving the keyboard.',
    placement: 'bottom',
  },
  {
    id: 'tour-dashboard',
    targetSelector: '[data-tour="dashboard-main"]',
    title: 'Your customizable financial command center',
    description:
      'Track net worth, cash flow, heatmaps, and budgets in real time. Drag widgets to reorder or hide cards anytime via Customize.',
    placement: 'top',
  },
  {
    id: 'tour-ai-orb',
    targetSelector: '[data-tour="ai-orb"]',
    title: 'Context-aware AI Financial Coach',
    description:
      'Tap the AI orb from any screen to ask questions grounded strictly in your real database balances—never invented figures.',
    placement: 'left',
  },
  {
    id: 'tour-settings',
    targetSelector: '[data-tour="settings-nav"]',
    title: 'Security, Google Sheets & Demo Controls',
    description:
      'Enable 2FA, connect Google Sheets, export Excel/JSON backups, or remove Demo Mode sample records in one click from Settings.',
    placement: 'right',
  },
] as const;

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

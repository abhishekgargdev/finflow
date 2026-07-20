export const GOOGLE_SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const GOOGLE_SHEETS_SPREADSHEET_TITLE = 'FinFlow Data';

export const GOOGLE_SHEETS_SUMMARY_TAB = 'Summary';

export const GOOGLE_SHEETS_SYNC_MODULES = [
  'income',
  'expenses',
  'accounts',
  'categories',
  'loans',
  'investments',
  'groups',
  'budgets',
] as const;

export type GoogleSheetsSyncModule = (typeof GOOGLE_SHEETS_SYNC_MODULES)[number];

export const GOOGLE_SHEETS_TAB_NAMES: Record<GoogleSheetsSyncModule, string> = {
  income: 'Income',
  expenses: 'Expenses',
  accounts: 'Accounts',
  categories: 'Categories',
  loans: 'Loans',
  investments: 'Investments',
  groups: 'Group Expenses',
  budgets: 'Budgets',
};

export const GOOGLE_SHEETS_ALL_TABS = [
  GOOGLE_SHEETS_SUMMARY_TAB,
  GOOGLE_SHEETS_TAB_NAMES.income,
  GOOGLE_SHEETS_TAB_NAMES.expenses,
  GOOGLE_SHEETS_TAB_NAMES.accounts,
  GOOGLE_SHEETS_TAB_NAMES.categories,
  GOOGLE_SHEETS_TAB_NAMES.loans,
  GOOGLE_SHEETS_TAB_NAMES.investments,
  GOOGLE_SHEETS_TAB_NAMES.groups,
  GOOGLE_SHEETS_TAB_NAMES.budgets,
] as const;

export interface GoogleSheetsModuleDescriptor {
  id: GoogleSheetsSyncModule;
  tabName: string;
  label: string;
  description: string;
}

export const GOOGLE_SHEETS_MODULE_DESCRIPTORS: readonly GoogleSheetsModuleDescriptor[] = [
  {
    id: 'income',
    tabName: GOOGLE_SHEETS_TAB_NAMES.income,
    label: 'Income',
    description: 'Received, scheduled, and recurring income records',
  },
  {
    id: 'expenses',
    tabName: GOOGLE_SHEETS_TAB_NAMES.expenses,
    label: 'Expenses',
    description: 'Categorized spending, merchants, payment methods, and tags',
  },
  {
    id: 'accounts',
    tabName: GOOGLE_SHEETS_TAB_NAMES.accounts,
    label: 'Accounts',
    description: 'Bank, wallet, cash, and credit card balances & limits',
  },
  {
    id: 'categories',
    tabName: GOOGLE_SHEETS_TAB_NAMES.categories,
    label: 'Categories',
    description: 'Custom and default income/expense category hierarchy',
  },
  {
    id: 'loans',
    tabName: GOOGLE_SHEETS_TAB_NAMES.loans,
    label: 'Loans',
    description: 'Money lent/borrowed, interest rates, EMIs, and due dates',
  },
  {
    id: 'investments',
    tabName: GOOGLE_SHEETS_TAB_NAMES.investments,
    label: 'Investments',
    description: 'Portfolio holdings, quantities, avg buy prices, and valuations',
  },
  {
    id: 'groups',
    tabName: GOOGLE_SHEETS_TAB_NAMES.groups,
    label: 'Group Expenses',
    description: 'Splitwise-style shared group expenses and split metadata',
  },
  {
    id: 'budgets',
    tabName: GOOGLE_SHEETS_TAB_NAMES.budgets,
    label: 'Budgets',
    description: 'Monthly spending limits and alert thresholds',
  },
] as const;

export const GOOGLE_CONNECTION_STATUSES = [
  'connected',
  'disconnected',
  'token_expired',
  'syncing',
  'error',
] as const;

export type GoogleConnectionStatus = (typeof GOOGLE_CONNECTION_STATUSES)[number];

export const GOOGLE_AUTH_MODES = ['oauth_offline', 'workspace_popup'] as const;
export type GoogleAuthMode = (typeof GOOGLE_AUTH_MODES)[number];

export const GOOGLE_SYNC_TRIGGERS = ['manual', 'cron'] as const;
export type GoogleSyncTrigger = (typeof GOOGLE_SYNC_TRIGGERS)[number];

export const GOOGLE_SHEETS_CONFIG = {
  ROW_CHUNK_SIZE: 5_000,
  MAX_RETRY_ATTEMPTS: 4,
  BASE_BACKOFF_MS: 600,
  MAX_BACKOFF_MS: 12_000,
  OAUTH_STATE_COOKIE_NAME: 'finflow_google_sheets_oauth_nonce',
  OAUTH_STATE_TTL_SECONDS: 600,
  GOOGLE_ACCESS_TOKEN_HEADER: 'x-google-access-token',
  CALLBACK_MESSAGE_TYPE_SUCCESS: 'FINFLOW_GOOGLE_SHEETS_CONNECTED',
  CALLBACK_MESSAGE_TYPE_ERROR: 'FINFLOW_GOOGLE_SHEETS_ERROR',
} as const;

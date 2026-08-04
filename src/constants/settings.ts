export const SETTINGS_TAB_IDS = [
  'profile',
  'preferences',
  'appearance',
  'notifications',
  'security',
  'ai',
  'integrations',
  'data',
  'lists',
] as const;

export type SettingsTabId = (typeof SETTINGS_TAB_IDS)[number];

export interface SettingsTabMeta {
  id: SettingsTabId;
  label: string;
  description: string;
}

export const SETTINGS_TABS: readonly SettingsTabMeta[] = [
  { id: 'profile', label: 'Profile', description: 'Personal identity, avatar, email, and phone' },
  {
    id: 'preferences',
    label: 'Preferences',
    description: 'Currency, number & date formats, fiscal month, and default account',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Theme mode, accent palette, motion, and interface density',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Per-channel alerts, quiet hours, and Web Push devices',
  },
  {
    id: 'security',
    label: 'Security',
    description: 'Password, active sessions, TOTP 2FA, login audit, and account deletion',
  },
  {
    id: 'ai',
    label: 'AI Advisor',
    description: 'Enable AI, preferred provider, privacy controls, and history',
  },
  {
    id: 'integrations',
    label: 'Integrations',
    description: 'Connected external workspaces like Google Sheets',
  },
  {
    id: 'data',
    label: 'Data',
    description: 'Export backups, import history, and workspace data reset',
  },
  {
    id: 'lists',
    label: 'Manage Lists',
    description: 'Shortcuts to categories, tags, and custom payment methods',
  },
] as const;

export const NUMBER_FORMATS = ['indian', 'international'] as const;
export type NumberFormatStyle = (typeof NUMBER_FORMATS)[number];

export const DATE_FORMATS = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD MMM YYYY',
] as const;
export type DateFormatStyle = (typeof DATE_FORMATS)[number];

export const FIRST_DAYS_OF_WEEK = ['monday', 'sunday', 'saturday'] as const;
export type FirstDayOfWeek = (typeof FIRST_DAYS_OF_WEEK)[number];

export const SUPPORTED_LANGUAGES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-US', label: 'English (United States)' },
  { code: 'en-GB', label: 'English (United Kingdom)' },
  { code: 'hi-IN', label: 'Hindi (India)' },
] as const;

export const SUPPORTED_LANGUAGE_CODES = ['en-IN', 'en-US', 'en-GB', 'hi-IN'] as const;
export type SupportedLanguageCode = (typeof SUPPORTED_LANGUAGE_CODES)[number];

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export const THEME_MODES = ['dark', 'light', 'system'] as const;
export type SettingsThemeMode = (typeof THEME_MODES)[number];

export const ACCENT_COLORS = ['sky', 'blue', 'emerald', 'violet', 'amber', 'rose'] as const;
export type AccentColorKey = (typeof ACCENT_COLORS)[number];

export interface AccentColorOption {
  id: AccentColorKey;
  label: string;
  swatchClass: string;
}

export const ACCENT_COLOR_OPTIONS: readonly AccentColorOption[] = [
  { id: 'sky', label: 'Cyan Sky', swatchClass: 'bg-sky-400' },
  { id: 'blue', label: 'Cobalt Blue', swatchClass: 'bg-blue-500' },
  { id: 'emerald', label: 'Emerald', swatchClass: 'bg-emerald-500' },
  { id: 'violet', label: 'Violet', swatchClass: 'bg-violet-500' },
  { id: 'amber', label: 'Amber', swatchClass: 'bg-amber-500' },
  { id: 'rose', label: 'Rose', swatchClass: 'bg-rose-500' },
] as const;

export const REDUCED_MOTION_MODES = ['system', 'always', 'never'] as const;
export type ReducedMotionMode = (typeof REDUCED_MOTION_MODES)[number];

export const UI_DENSITIES = ['comfortable', 'compact'] as const;
export type UiDensityMode = (typeof UI_DENSITIES)[number];

export const NOTIFICATION_TYPES = [
  'budgetAlerts',
  'billReminders',
  'loanDue',
  'investmentAlerts',
  'weeklyReport',
  'aiInsights',
] as const;

export type NotificationTypeKey = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationTypeMeta {
  key: NotificationTypeKey;
  label: string;
  description: string;
}

export const NOTIFICATION_TYPE_LIST: readonly NotificationTypeMeta[] = [
  {
    key: 'budgetAlerts',
    label: 'Budget Alerts',
    description: 'Warn when category or overall monthly spending hits 80% or 100%',
  },
  {
    key: 'billReminders',
    label: 'Bill & Subscription Reminders',
    description: 'Upcoming recurring expenses, credit card dues, and renewals',
  },
  {
    key: 'loanDue',
    label: 'Loan & EMI Due Dates',
    description: 'Upcoming EMI dates and overdue lending/borrowing alerts',
  },
  {
    key: 'investmentAlerts',
    label: 'Investment & SIP Alerts',
    description: 'Holding price-drop alerts and upcoming SIP dates',
  },
  {
    key: 'weeklyReport',
    label: 'Weekly Financial Summary',
    description: 'Cash flow recap, top spending categories, and net savings digest',
  },
  {
    key: 'aiInsights',
    label: 'AI Proactive Insights',
    description: 'Weekly subscription creep, savings rate, and emergency-fund insights',
  },
] as const;

export const AI_PROVIDER_PREFERENCES = ['auto', 'gemini', 'grok', 'nvidia'] as const;
export type AiProviderPreference = (typeof AI_PROVIDER_PREFERENCES)[number];

export interface PaymentMethodItem {
  id: string;
  label: string;
  enabled: boolean;
  isDefault: boolean;
}

export const DEFAULT_PAYMENT_METHOD_ITEMS: readonly PaymentMethodItem[] = [
  { id: 'upi', label: 'UPI', enabled: true, isDefault: true },
  { id: 'card', label: 'Credit / Debit Card', enabled: true, isDefault: true },
  { id: 'netbanking', label: 'Net Banking', enabled: true, isDefault: true },
  { id: 'cash', label: 'Cash', enabled: true, isDefault: true },
  { id: 'other', label: 'Other', enabled: true, isDefault: true },
] as const;

export const SETTINGS_STORAGE_KEYS = {
  ACCENT: 'finflow:accent-color',
  DENSITY: 'finflow:ui-density',
  REDUCED_MOTION: 'finflow:reduced-motion',
} as const;

export const SETTINGS_LIMITS = {
  MAX_AVATAR_BYTES: 5 * 1024 * 1024,
  MAX_PAYMENT_METHODS: 20,
  EMAIL_CHANGE_TOKEN_TTL_MS: 30 * 60 * 1000,
  ACCOUNT_DELETE_TOKEN_TTL_MS: 30 * 60 * 1000,
  TOTP_STEP_SECONDS: 30,
  TOTP_DIGITS: 6,
  TOTP_BACKUP_CODES_COUNT: 8,
} as const;

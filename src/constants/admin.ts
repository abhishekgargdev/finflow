export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ANNOUNCEMENT_SEVERITIES = ['info', 'success', 'warning', 'maintenance'] as const;
export type AnnouncementSeverity = (typeof ANNOUNCEMENT_SEVERITIES)[number];

export const EMAIL_LOG_STATUSES = ['sent', 'failed'] as const;
export type EmailLogStatus = (typeof EMAIL_LOG_STATUSES)[number];

export const CRON_RUN_STATUSES = ['success', 'failed', 'running'] as const;
export type CronRunStatus = (typeof CRON_RUN_STATUSES)[number];

export const INBOX_ITEM_KINDS = ['contact', 'feedback'] as const;
export type InboxItemKind = (typeof INBOX_ITEM_KINDS)[number];

export interface RegisteredCronJob {
  readonly key: string;
  readonly name: string;
  readonly path: string;
  readonly schedule: string;
  readonly description: string;
}

/**
 * Authoritative registry matching vercel.json cron schedules.
 * Used both for Cron status display and strict allowlisted manual triggers.
 */
export const REGISTERED_CRON_JOBS: readonly RegisteredCronJob[] = [
  {
    key: 'recurring',
    name: 'Recurring Transactions',
    path: '/api/cron/recurring',
    schedule: '0 0 * * *',
    description: 'Materializes due recurring income and expense entries.',
  },
  {
    key: 'bills',
    name: 'Bills & Subscriptions Reminders',
    path: '/api/cron/bills',
    schedule: '0 1 * * *',
    description: 'Marks overdue bills and sends due-soon reminders via NotificationService.',
  },
  {
    key: 'google-sheets-sync',
    name: 'Google Sheets Daily Sync',
    path: '/api/cron/google-sheets-sync',
    schedule: '0 2 * * *',
    description: 'Syncs connected user workspaces to their Google Sheets workbooks.',
  },
  {
    key: 'trash-purge',
    name: 'Trash 30-Day Purge',
    path: '/api/cron/trash-purge',
    schedule: '30 2 * * *',
    description: 'Permanently purges soft-deleted records older than 30 days.',
  },
  {
    key: 'loans-overdue',
    name: 'Overdue Loan Alerts',
    path: '/api/cron/loans-overdue',
    schedule: '0 3 * * *',
    description: 'Flags overdue loans and dispatches owner reminders.',
  },
  {
    key: 'investments-refresh',
    name: 'Investments Quote Refresh',
    path: '/api/cron/investments-refresh',
    schedule: '0 */4 * * *',
    description: 'Refreshes live market prices, NAVs, loss alerts, and SIP reminders.',
  },
  {
    key: 'ai-weekly-insights',
    name: 'AI Weekly Insights',
    path: '/api/cron/ai-weekly-insights',
    schedule: '0 4 * * 1',
    description: 'Generates weekly financial health insights and monthly summaries.',
  },
  {
    key: 'documents-expiry',
    name: 'Document Expiry Reminders',
    path: '/api/cron/documents-expiry',
    schedule: '0 5 * * *',
    description: 'Sends expiry reminders for vault documents nearing renewal.',
  },
  {
    key: 'digest',
    name: 'Notification Email Digest',
    path: '/api/cron/digest',
    schedule: '0 6 * * *',
    description: 'Batches daily and weekly notification email summaries.',
  },
  {
    key: 'reports',
    name: 'Scheduled PDF Reports',
    path: '/api/cron/reports',
    schedule: '30 6 * * *',
    description: 'Renders and emails weekly/monthly scheduled PDF reports.',
  },
  {
    key: 'networth',
    name: 'Net Worth Monthly Snapshots',
    path: '/api/cron/networth',
    schedule: '0 7 * * *',
    description: 'Captures monthly net worth snapshots and 6-month valuation reminders.',
  },
] as const;

export const REGISTERED_CRON_JOB_MAP = new Map<string, RegisteredCronJob>(
  REGISTERED_CRON_JOBS.map((job) => [job.key, job]),
);

/**
 * Rough per-call USD cost estimates used for operator visibility on the AI Usage page.
 */
export const AI_ESTIMATED_COST_USD_PER_CALL = {
  gemini: 0.0004,
  grok: 0.0025,
  nvidia: 0.0012,
} as const;

export const ADMIN_LIMITS = {
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  DAILY_SIGNUP_WINDOW_DAYS: 14,
  ACTIVE_USER_WINDOW_DAYS: 7,
  HEALTH_PING_TIMEOUT_MS: 5000,
  FEATURE_FLAGS_CACHE_KEY: 'finflow:system:feature-flags',
  FEATURE_FLAGS_CACHE_TTL_SECONDS: 30,
  DISMISSED_ANNOUNCEMENTS_STORAGE_KEY: 'finflow:dismissed-announcements',
} as const;

export const DEFAULT_FEATURE_FLAGS = {
  showPricingPage: true,
  signupsOpen: true,
  aiEnabled: true,
  maintenanceMode: false,
  maintenanceMessage:
    'FinFlow is undergoing scheduled maintenance. Your data is safe and full access will return shortly.',
} as const;

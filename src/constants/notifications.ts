import type { NotificationTypeKey } from '@/constants/settings';
import { ROUTES, type AppRoute } from '@/constants/routes';

export const NOTIFICATION_TYPES = [
  'budget_alert',
  'bill_due',
  'loan_due',
  'investment_alert',
  'goal_progress',
  'ai_insight',
  'group_invite',
  'group_settlement',
  'import_done',
  'security',
  'system',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_SEVERITIES = ['info', 'success', 'warning', 'critical'] as const;
export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];

export const NOTIFICATION_DELIVERY_STATUSES = ['sent', 'batched', 'skipped', 'failed'] as const;
export type NotificationDeliveryStatus = (typeof NOTIFICATION_DELIVERY_STATUSES)[number];

export const EMAIL_DIGEST_MODES = ['instant', 'daily_digest'] as const;
export type EmailDigestMode = (typeof EMAIL_DIGEST_MODES)[number];

export interface NotificationTypeMetadata {
  type: NotificationType;
  label: string;
  shortLabel: string;
  description: string;
  defaultLink: AppRoute;
  /** Mapped UserSettings.notifications.channels key, or null for always-enabled system/security types. */
  preferenceKey: NotificationTypeKey | null;
  /** Whether critical alerts of this type bypass quiet hours and daily digest batching. */
  bypassQuietHoursWhenCritical: boolean;
}

export const NOTIFICATION_TYPE_META: Record<NotificationType, NotificationTypeMetadata> = {
  budget_alert: {
    type: 'budget_alert',
    label: 'Budget Alerts',
    shortLabel: 'Budgets',
    description: 'Category and overall monthly spending threshold alerts',
    defaultLink: ROUTES.BUDGETS,
    preferenceKey: 'budgetAlerts',
    bypassQuietHoursWhenCritical: false,
  },
  bill_due: {
    type: 'bill_due',
    label: 'Bills & Renewals',
    shortLabel: 'Bills',
    description: 'Upcoming recurring bills, subscriptions, and document renewals',
    defaultLink: ROUTES.EXPENSES,
    preferenceKey: 'billReminders',
    bypassQuietHoursWhenCritical: false,
  },
  loan_due: {
    type: 'loan_due',
    label: 'Loan & EMI Due',
    shortLabel: 'Loans',
    description: 'EMI due dates, overdue repayments, and lending reminders',
    defaultLink: ROUTES.LOANS,
    preferenceKey: 'loanDue',
    bypassQuietHoursWhenCritical: false,
  },
  investment_alert: {
    type: 'investment_alert',
    label: 'Investments & SIP',
    shortLabel: 'Investments',
    description: 'Price-drop alerts and upcoming SIP installment reminders',
    defaultLink: ROUTES.INVESTMENTS,
    preferenceKey: 'investmentAlerts',
    bypassQuietHoursWhenCritical: false,
  },
  goal_progress: {
    type: 'goal_progress',
    label: 'Goal Milestones',
    shortLabel: 'Goals',
    description: 'Savings goal milestones and target completion celebrations',
    defaultLink: ROUTES.AI_ADVISOR,
    preferenceKey: 'weeklyReport',
    bypassQuietHoursWhenCritical: false,
  },
  ai_insight: {
    type: 'ai_insight',
    label: 'AI Insights',
    shortLabel: 'AI Advisor',
    description: 'Proactive cashflow findings and monthly financial health reports',
    defaultLink: ROUTES.AI_ADVISOR,
    preferenceKey: 'aiInsights',
    bypassQuietHoursWhenCritical: false,
  },
  group_invite: {
    type: 'group_invite',
    label: 'Group Invites',
    shortLabel: 'Invites',
    description: 'Invitations to join shared expense groups',
    defaultLink: ROUTES.GROUPS,
    preferenceKey: null,
    bypassQuietHoursWhenCritical: false,
  },
  group_settlement: {
    type: 'group_settlement',
    label: 'Group Settlements',
    shortLabel: 'Settlements',
    description: 'Recorded group settlements and balance reminders',
    defaultLink: ROUTES.GROUPS,
    preferenceKey: null,
    bypassQuietHoursWhenCritical: false,
  },
  import_done: {
    type: 'import_done',
    label: 'Imports & Sync',
    shortLabel: 'Imports',
    description: 'Excel/CSV import completion and Google Sheets sync notices',
    defaultLink: ROUTES.IMPORT_EXPORT,
    preferenceKey: null,
    bypassQuietHoursWhenCritical: false,
  },
  security: {
    type: 'security',
    label: 'Security',
    shortLabel: 'Security',
    description: 'Password changes, 2FA updates, and suspicious login notices',
    defaultLink: ROUTES.SETTINGS,
    preferenceKey: null,
    bypassQuietHoursWhenCritical: true,
  },
  system: {
    type: 'system',
    label: 'System',
    shortLabel: 'System',
    description: 'Product updates, test alerts, and workspace notices',
    defaultLink: ROUTES.DASHBOARD,
    preferenceKey: null,
    bypassQuietHoursWhenCritical: false,
  },
};

export const NOTIFICATION_LIMITS = {
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
  DROPDOWN_LIMIT: 8,
  MAX_TITLE_LENGTH: 160,
  MAX_BODY_LENGTH: 1000,
  MAX_LINK_LENGTH: 256,
  MAX_DEDUPE_KEY_LENGTH: 180,
  SSE_HEARTBEAT_MS: 25_000,
  SSE_SYNC_INTERVAL_MS: 15_000,
  POLL_INTERVAL_MS: 30_000,
  DIGEST_MAX_ITEMS_PER_USER: 30,
  DIGEST_MAX_USERS_PER_RUN: 250,
} as const;

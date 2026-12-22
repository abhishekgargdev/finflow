export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'restore',
  'login',
  'export',
  'import',
  'share',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITIES = [
  'auth',
  'expense',
  'income',
  'transfer',
  'account',
  'category',
  'tag',
  'budget',
  'bill',
  'loan',
  'holding',
  'group',
  'document',
  'goal',
  'asset',
  'liability',
  'saved_report',
  'custom_chart',
  'dashboard_layout',
  'insight_report',
  'settings',
  'user',
  'import_export',
  'admin_user',
  'feature_flags',
  'announcement',
  'cron_job',
  'inbox',
  'email_log',
] as const;

export type AuditEntityType = (typeof AUDIT_ENTITIES)[number];

export const AUDIT_ACTION_META: Record<
  AuditAction,
  { label: string; verb: string; toneClass: string }
> = {
  create: { label: 'Created', verb: 'created', toneClass: 'text-gain' },
  update: { label: 'Updated', verb: 'updated', toneClass: 'text-accent' },
  delete: { label: 'Deleted', verb: 'deleted', toneClass: 'text-loss' },
  restore: { label: 'Restored', verb: 'restored', toneClass: 'text-gain' },
  login: { label: 'Sign In', verb: 'signed in', toneClass: 'text-info' },
  export: { label: 'Exported', verb: 'exported', toneClass: 'text-fg-secondary' },
  import: { label: 'Imported', verb: 'imported', toneClass: 'text-accent' },
  share: { label: 'Shared', verb: 'shared', toneClass: 'text-info' },
};

export const AUDIT_ENTITY_LABELS: Record<AuditEntityType, string> = {
  auth: 'Authentication',
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  account: 'Account',
  category: 'Category',
  tag: 'Tag',
  budget: 'Budget',
  bill: 'Bill',
  loan: 'Loan',
  holding: 'Holding',
  group: 'Group',
  document: 'Document',
  goal: 'Savings Goal',
  asset: 'Asset',
  liability: 'Liability',
  saved_report: 'Saved Report',
  custom_chart: 'Custom Chart',
  dashboard_layout: 'Dashboard Layout',
  insight_report: 'Multi-Chart Report',
  settings: 'Settings',
  user: 'User Profile',
  import_export: 'Import / Export',
  admin_user: 'Admin User Action',
  feature_flags: 'Feature Flags',
  announcement: 'System Announcement',
  cron_job: 'Cron Job',
  inbox: 'Support Inbox',
  email_log: 'Email Delivery',
};

/**
 * Fields that must never be stored in audit log snapshots or field-level diffs.
 */
export const AUDIT_REDACTED_FIELDS: ReadonlySet<string> = new Set([
  'password',
  'passwordHash',
  'salt',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'twoFactorSecret',
  'backupCodes',
  'inviteTokenHash',
  'tokenHash',
  'apiKey',
  'privateKey',
  '__v',
]);

export const AUDIT_LIMITS = {
  DEFAULT_PAGE_SIZE: 30,
  MAX_PAGE_SIZE: 100,
  MAX_HISTORY_ITEMS: 100,
  MAX_STRING_VALUE_LENGTH: 240,
  MAX_DIFF_FIELDS: 40,
} as const;

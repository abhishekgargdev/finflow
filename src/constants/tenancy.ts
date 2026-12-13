export const WORKSPACE_ROLES = ['owner', 'editor', 'viewer'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const WORKSPACE_MEMBER_STATUSES = ['active', 'invited', 'suspended'] as const;
export type WorkspaceMemberStatus = (typeof WORKSPACE_MEMBER_STATUSES)[number];

export const RBAC_ACTIONS = ['create', 'read', 'update', 'delete', 'manage', 'export', 'invite'] as const;
export type RbacAction = (typeof RBAC_ACTIONS)[number];

export const RBAC_RESOURCES = [
  'workspace',
  'workspace_member',
  'account',
  'transaction',
  'expense',
  'income',
  'transfer',
  'category',
  'budget',
  'bill',
  'group',
  'loan',
  'investment',
  'holding',
  'net_worth',
  'document',
  'media',
  'report',
  'insight',
  'goal',
  'ai',
  'import_export',
  'fx',
  'notification',
  'settings',
] as const;
export type RbacResource = (typeof RBAC_RESOURCES)[number];

export const WEEK_START_DAYS = ['sunday', 'monday', 'saturday'] as const;
export type WeekStartDay = (typeof WEEK_START_DAYS)[number];

export const WORKSPACE_DEFAULTS = {
  NAME_SUFFIX: 'Personal Workspace',
  BASE_CURRENCY: 'INR',
  TIMEZONE: 'Asia/Kolkata',
  MONTH_START_DAY: 1,
  WEEK_STARTS_ON: 'monday' as WeekStartDay,
  FINANCIAL_YEAR_START_MONTH: 4, // April (Indian & many international FY calendars)
} as const;

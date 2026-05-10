export const GROUP_SPLIT_TYPES = ['equal', 'exact', 'percentage', 'shares'] as const;
export type GroupSplitType = (typeof GROUP_SPLIT_TYPES)[number];

export const GROUP_SPLIT_TYPE_LABELS: Record<GroupSplitType, string> = {
  equal: 'Equal',
  exact: 'Exact',
  percentage: 'Percentage',
  shares: 'Shares',
};

export const GROUP_MEMBER_STATUSES = ['active', 'invited', 'guest'] as const;
export type GroupMemberStatus = (typeof GROUP_MEMBER_STATUSES)[number];

export const GROUP_SETTLEMENT_METHODS = ['upi', 'cash', 'bank_transfer', 'card', 'other'] as const;
export type GroupSettlementMethod = (typeof GROUP_SETTLEMENT_METHODS)[number];

export const GROUP_SETTLEMENT_METHOD_LABELS: Record<GroupSettlementMethod, string> = {
  upi: 'UPI',
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
  card: 'Card',
  other: 'Other',
};

export const GROUP_ACTIVITY_ACTIONS = [
  'group_created',
  'group_updated',
  'member_added',
  'member_invited',
  'member_joined',
  'member_removed',
  'expense_created',
  'expense_updated',
  'expense_deleted',
  'expense_mirrored',
  'settlement_recorded',
  'reminder_sent',
] as const;
export type GroupActivityAction = (typeof GROUP_ACTIVITY_ACTIONS)[number];

export const GROUP_ICONS = [
  'users',
  'plane',
  'home',
  'utensils',
  'car',
  'briefcase',
  'heart',
  'gift',
  'sparkles',
  'coffee',
] as const;
export type GroupIconKey = (typeof GROUP_ICONS)[number];

export const GROUP_COLORS = [
  '#38BDF8',
  '#22C55E',
  '#F59E0B',
  '#A78BFA',
  '#FB7185',
  '#2DD4BF',
  '#F97316',
  '#60A5FA',
] as const;

export const GROUP_DEFAULT_CATEGORIES = [
  'Food',
  'Groceries',
  'Rent',
  'Travel',
  'Transport',
  'Fuel',
  'Bills and Utilities',
  'Entertainment',
  'Shopping',
  'Other',
] as const;

export const GROUP_LIMITS = {
  MAX_GROUP_NAME_LENGTH: 80,
  MAX_MEMBER_NAME_LENGTH: 80,
  MAX_MEMBERS_PER_GROUP: 50,
  MAX_EXPENSE_TITLE_LENGTH: 140,
  MAX_NOTES_LENGTH: 500,
  MAX_CATEGORY_LENGTH: 60,
  INVITE_EXPIRY_DAYS: 7,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
} as const;

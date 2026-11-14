export const TRASH_ENTITIES = [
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
] as const;

export type TrashEntityType = (typeof TRASH_ENTITIES)[number];

export interface TrashEntityMeta {
  label: string;
  pluralLabel: string;
  moduleHref: string;
  affectsBalance: boolean;
}

export const TRASH_ENTITY_META: Record<TrashEntityType, TrashEntityMeta> = {
  expense: {
    label: 'Expense',
    pluralLabel: 'Expenses',
    moduleHref: '/expenses',
    affectsBalance: true,
  },
  income: {
    label: 'Income',
    pluralLabel: 'Income',
    moduleHref: '/income',
    affectsBalance: true,
  },
  transfer: {
    label: 'Transfer',
    pluralLabel: 'Transfers',
    moduleHref: '/accounts',
    affectsBalance: true,
  },
  account: {
    label: 'Account',
    pluralLabel: 'Accounts',
    moduleHref: '/accounts',
    affectsBalance: false,
  },
  category: {
    label: 'Category',
    pluralLabel: 'Categories',
    moduleHref: '/categories',
    affectsBalance: false,
  },
  tag: {
    label: 'Tag',
    pluralLabel: 'Tags',
    moduleHref: '/categories',
    affectsBalance: false,
  },
  budget: {
    label: 'Budget',
    pluralLabel: 'Budgets',
    moduleHref: '/budgets',
    affectsBalance: false,
  },
  bill: {
    label: 'Bill',
    pluralLabel: 'Bills',
    moduleHref: '/bills',
    affectsBalance: false,
  },
  loan: {
    label: 'Loan',
    pluralLabel: 'Loans',
    moduleHref: '/loans',
    affectsBalance: false,
  },
  holding: {
    label: 'Holding',
    pluralLabel: 'Holdings',
    moduleHref: '/investments',
    affectsBalance: false,
  },
  group: {
    label: 'Group',
    pluralLabel: 'Groups',
    moduleHref: '/groups',
    affectsBalance: false,
  },
  document: {
    label: 'Document',
    pluralLabel: 'Documents',
    moduleHref: '/documents',
    affectsBalance: false,
  },
  goal: {
    label: 'Savings Goal',
    pluralLabel: 'Goals',
    moduleHref: '/advisor',
    affectsBalance: false,
  },
  asset: {
    label: 'Asset',
    pluralLabel: 'Assets',
    moduleHref: '/net-worth',
    affectsBalance: false,
  },
  liability: {
    label: 'Liability',
    pluralLabel: 'Liabilities',
    moduleHref: '/net-worth',
    affectsBalance: false,
  },
  saved_report: {
    label: 'Saved Report',
    pluralLabel: 'Saved Reports',
    moduleHref: '/reports',
    affectsBalance: false,
  },
};

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_EXPIRING_SOON_DAYS = 5;

export const TRASH_LIMITS = {
  DEFAULT_PAGE_SIZE: 25,
  MAX_PAGE_SIZE: 100,
  PER_COLLECTION_FETCH_CAP: 200,
} as const;

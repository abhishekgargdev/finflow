export const SEARCH_GROUPS = [
  'transactions',
  'accounts',
  'categories',
  'loans',
  'holdings',
  'groups',
  'documents',
  'pages',
] as const;

export type SearchGroupKey = (typeof SEARCH_GROUPS)[number];

export interface SearchGroupMeta {
  label: string;
  emptyLabel: string;
}

export const SEARCH_GROUP_META: Record<SearchGroupKey, SearchGroupMeta> = {
  transactions: { label: 'Transactions', emptyLabel: 'No matching transactions' },
  accounts: { label: 'Accounts', emptyLabel: 'No matching accounts' },
  categories: { label: 'Categories', emptyLabel: 'No matching categories' },
  loans: { label: 'Loans & Lending', emptyLabel: 'No matching loans' },
  holdings: { label: 'Holdings', emptyLabel: 'No matching holdings' },
  groups: { label: 'Groups', emptyLabel: 'No matching groups' },
  documents: { label: 'Documents', emptyLabel: 'No matching documents' },
  pages: { label: 'Pages', emptyLabel: 'No matching pages' },
};

export const SEARCH_LIMITS = {
  MIN_QUERY_LENGTH: 1,
  MAX_QUERY_LENGTH: 80,
  DEFAULT_PER_GROUP_LIMIT: 5,
  MAX_PER_GROUP_LIMIT: 15,
  MAX_RECENT_SEARCHES: 6,
  DEBOUNCE_MS: 220,
} as const;

export const RECENT_SEARCHES_STORAGE_KEY = 'finflow:recent-searches:v1';

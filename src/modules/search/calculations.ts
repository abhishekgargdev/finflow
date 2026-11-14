import { NAV_ITEMS } from '@/config/navigation';
import { SEARCH_GROUPS, SEARCH_LIMITS, type SearchGroupKey } from '@/constants/search';
import type { SearchResultItemDTO } from './schema';

const PAGE_KEYWORDS: Record<string, string> = {
  dashboard: 'overview home summary kpi widgets cashflow',
  expenses: 'spend debit transactions receipt bills payments',
  income: 'salary freelance dividend credit earnings',
  transactions: 'ledger history all expenses income transfers',
  accounts: 'bank cash wallet credit card balance transfer',
  categories: 'tags labels icons budgets groups',
  budgets: 'limits spending cap alerts monthly',
  bills: 'subscriptions recurring emi utility rent',
  calendar: 'schedule due dates timeline sip salary',
  groups: 'splitwise shared expenses friends settle',
  loans: 'lending borrowed lent counterparty emi debt',
  investments: 'stocks mutual funds gold crypto sip portfolio xirr',
  'net-worth': 'assets property vehicle liabilities wealth valuation',
  advisor: 'ai chat coach goals simulator insights',
  documents: 'vault receipts pdf policies warranty expiry',
  'import-export': 'excel csv backup restore spreadsheet sheets',
  reports: 'analytics pdf export tax summary cash flow',
  notifications: 'alerts inbox reminders unread digest',
  activity: 'audit log history trail changes security',
  trash: 'recycle bin deleted restore recover purge',
  settings: 'profile currency timezone 2fa security notifications theme',
  help: 'docs documentation faq tour shortcuts support',
};

/**
 * Computes a relevance score for ranking search hits within a group.
 * Exact title > prefix title > word-boundary title > substring title > subtitle match.
 */
export function scoreSearchMatch(query: string, title: string, subtitle = ''): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const t = title.toLowerCase();
  const s = subtitle.toLowerCase();

  if (t === q) return 100;
  if (t.startsWith(q)) return 85;
  if (t.split(/[\s\-_/]+/).some((word) => word.startsWith(q))) return 70;
  if (t.includes(q)) return 55;
  if (s.startsWith(q)) return 40;
  if (s.includes(q)) return 25;
  return 10;
}

/**
 * Parses an optional comma-separated `types` query param into validated search groups.
 */
export function parseRequestedSearchGroups(rawTypes?: string): SearchGroupKey[] {
  if (!rawTypes || rawTypes.trim().length === 0) {
    return [...SEARCH_GROUPS];
  }
  const allowed = new Set<string>(SEARCH_GROUPS);
  const parsed = rawTypes
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part): part is SearchGroupKey => allowed.has(part));

  return parsed.length > 0 ? Array.from(new Set(parsed)) : [...SEARCH_GROUPS];
}

/**
 * Searches authenticated FinFlow workspace pages by label, path, and domain keywords.
 */
export function searchAppPages(query: string, limit: number): SearchResultItemDTO[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const matches = NAV_ITEMS.map((item) => {
    const keywords = `${PAGE_KEYWORDS[item.id] ?? ''} ${item.keywords}`;
    const searchable = `${item.label} ${item.href} ${keywords}`.toLowerCase();
    if (!searchable.includes(q)) return null;

    const score = scoreSearchMatch(q, item.label, `${item.href} ${keywords}`);
    return {
      score,
      dto: {
        id: `page:${item.id}`,
        group: 'pages' as const,
        subType: item.group,
        title: item.label,
        subtitle: item.href,
        href: item.href,
        amountMinor: null,
        currency: null,
        dateIso: null,
      },
    };
  })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.dto);

  return matches;
}

/**
 * Prepends a search term into the recent-searches list with case-insensitive deduplication.
 */
export function dedupeAndCapRecentSearches(
  existing: readonly string[],
  nextQuery: string,
  maxItems: number = SEARCH_LIMITS.MAX_RECENT_SEARCHES,
): string[] {
  const cleaned = nextQuery.trim();
  if (!cleaned) return [...existing].slice(0, maxItems);
  const lower = cleaned.toLowerCase();
  const rest = existing.filter((item) => item.trim().toLowerCase() !== lower);
  return [cleaned, ...rest].slice(0, maxItems);
}

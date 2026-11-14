import { describe, expect, it } from 'bun:test';
import {
  dedupeAndCapRecentSearches,
  parseRequestedSearchGroups,
  scoreSearchMatch,
  searchAppPages,
} from '../calculations';

describe('Global Search calculations', () => {
  it('ranks exact and prefix title matches above substring and subtitle matches', () => {
    const exact = scoreSearchMatch('hdfc', 'HDFC', '');
    const prefix = scoreSearchMatch('hdfc', 'HDFC Savings', '');
    const word = scoreSearchMatch('savings', 'HDFC Savings', '');
    const subtitle = scoreSearchMatch('upi', 'Coffee', 'Paid via UPI');

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(subtitle);
  });

  it('finds workspace pages by both label and domain keywords', () => {
    const trashMatches = searchAppPages('recycle bin', 5);
    expect(trashMatches.some((p) => p.href === '/trash')).toBe(true);

    const auditMatches = searchAppPages('audit', 5);
    expect(auditMatches.some((p) => p.href === '/activity')).toBe(true);
  });

  it('parses valid search group filters and falls back to all groups on invalid values', () => {
    expect(parseRequestedSearchGroups('transactions,accounts,accounts')).toEqual([
      'transactions',
      'accounts',
    ]);
    expect(parseRequestedSearchGroups('invalid_group').length).toBe(8);
  });

  it('deduplicates recent searches case-insensitively and caps length', () => {
    const list = dedupeAndCapRecentSearches(['HDFC', 'Rent', 'SIP', 'Gold'], 'hdfc', 3);
    expect(list).toEqual(['hdfc', 'Rent', 'SIP']);
  });
});

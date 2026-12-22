'use client';

import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { API_ROUTES } from '@/constants/routes';
import { RECENT_SEARCHES_STORAGE_KEY, SEARCH_LIMITS } from '@/constants/search';
import { http } from '@/lib/http';
import { dedupeAndCapRecentSearches } from './calculations';
import type { GlobalSearchResponseDTO } from './schema';

export const SEARCH_QUERY_KEYS = {
  global: (q: string) => ['search', 'global', q] as const,
};

export function useGlobalSearchQuery(debouncedQuery: string, enabled: boolean) {
  const trimmed = debouncedQuery.trim();
  return useQuery({
    queryKey: SEARCH_QUERY_KEYS.global(trimmed),
    queryFn: async ({ signal }) => {
      const response = await http.get<GlobalSearchResponseDTO>(API_ROUTES.SEARCH, {
        params: {
          q: trimmed,
          limit: SEARCH_LIMITS.DEFAULT_PER_GROUP_LIMIT,
        },
        signal,
      });
      return response.data;
    },
    enabled: enabled && trimmed.length >= SEARCH_LIMITS.MIN_QUERY_LENGTH,
    staleTime: 20_000,
    retry: false,
  });
}

function readStoredRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, SEARCH_LIMITS.MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function writeStoredRecentSearches(items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

/**
 * Persists recent command-palette queries in localStorage.
 */
export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>(() => readStoredRecentSearches());

  const addRecentSearch = useCallback((term: string) => {
    const cleaned = term.trim();
    if (cleaned.length < 2) return;
    setRecent((prev) => {
      const next = dedupeAndCapRecentSearches(prev, cleaned, SEARCH_LIMITS.MAX_RECENT_SEARCHES);
      writeStoredRecentSearches(next);
      return next;
    });
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    setRecent((prev) => {
      const next = prev.filter((item) => item !== term);
      writeStoredRecentSearches(next);
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecent([]);
    writeStoredRecentSearches([]);
  }, []);

  return {
    recent,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
  };
}

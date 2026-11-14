import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { SEARCH_GROUPS, SEARCH_LIMITS, type SearchGroupKey } from '@/constants/search';

export const searchGroupSchema = z.enum(SEARCH_GROUPS);

export const globalSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(SEARCH_LIMITS.MIN_QUERY_LENGTH, 'Enter at least 1 character to search')
    .max(SEARCH_LIMITS.MAX_QUERY_LENGTH),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SEARCH_LIMITS.MAX_PER_GROUP_LIMIT)
    .default(SEARCH_LIMITS.DEFAULT_PER_GROUP_LIMIT),
  types: z.string().trim().max(160).optional(),
});

export type GlobalSearchQuery = z.infer<typeof globalSearchQuerySchema>;

export const searchResultItemSchema = z.object({
  id: z.string(),
  group: searchGroupSchema,
  subType: z.string(),
  title: z.string(),
  subtitle: z.string(),
  href: z.string(),
  amountMinor: z.number().int().nullable(),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).nullable(),
  dateIso: z.string().nullable(),
});

export type SearchResultItemDTO = z.infer<typeof searchResultItemSchema>;

export interface SearchResultGroupDTO {
  group: SearchGroupKey;
  label: string;
  items: SearchResultItemDTO[];
  totalMatched: number;
}

export interface GlobalSearchResponseDTO {
  query: string;
  totalResults: number;
  groups: SearchResultGroupDTO[];
  tookMs: number;
}

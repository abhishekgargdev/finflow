'use client';

import { useQuery } from '@tanstack/react-query';
import type { AuditEntityType } from '@/constants/activity';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  ActivityListResponseDTO,
  ListActivityQuery,
  RecordHistoryResponseDTO,
} from './schema';

export const ACTIVITY_QUERY_KEYS = {
  all: ['activity'] as const,
  list: (query: Partial<ListActivityQuery>) => ['activity', 'list', query] as const,
  record: (entity: AuditEntityType, id: string) => ['activity', 'record', entity, id] as const,
};

export function useActivityListQuery(query: Partial<ListActivityQuery>) {
  return useQuery({
    queryKey: ACTIVITY_QUERY_KEYS.list(query),
    queryFn: async () => {
      const response = await http.get<ActivityListResponseDTO>(API_ROUTES.ACTIVITY, {
        params: {
          page: query.page,
          limit: query.limit,
          entity: query.entity,
          action: query.action,
          search: query.search || undefined,
          from: query.from || undefined,
          to: query.to || undefined,
        },
      });
      return response.data;
    },
    staleTime: 20_000,
  });
}

export function useRecordHistoryQuery(
  entity: AuditEntityType | null,
  id: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey:
      entity && id ? ACTIVITY_QUERY_KEYS.record(entity, id) : ['activity', 'record', 'idle'],
    queryFn: async () => {
      if (!entity || !id) {
        throw new Error('Missing record identifier');
      }
      const response = await http.get<RecordHistoryResponseDTO>(
        `${API_ROUTES.ACTIVITY}/${encodeURIComponent(entity)}/${encodeURIComponent(id)}`,
      );
      return response.data;
    },
    enabled: Boolean(enabled && entity && id),
    staleTime: 15_000,
  });
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_ROUTES } from '@/constants/routes';
import { TRASH_ENTITY_META, type TrashEntityType } from '@/constants/trash';
import { http } from '@/lib/http';
import { useToast } from '@/providers/toast-provider';
import type {
  ListTrashQuery,
  TrashDeleteResultDTO,
  TrashListResponseDTO,
  TrashRestoreResultDTO,
} from './schema';

export const TRASH_QUERY_KEYS = {
  all: ['trash'] as const,
  list: (query: Partial<ListTrashQuery>) => ['trash', 'list', query] as const,
};

export function useTrashListQuery(query: Partial<ListTrashQuery>) {
  return useQuery({
    queryKey: TRASH_QUERY_KEYS.list(query),
    queryFn: async () => {
      const response = await http.get<TrashListResponseDTO>(API_ROUTES.TRASH, {
        query: {
          page: query.page,
          limit: query.limit,
          entity: query.entity,
          search: query.search || undefined,
        },
      });
      return response.data;
    },
    staleTime: 15_000,
  });
}

export function useRestoreTrashItemMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (params: { entity: TrashEntityType; id: string }) => {
      const response = await http.post<TrashRestoreResultDTO>(
        `${API_ROUTES.TRASH}/${encodeURIComponent(params.entity)}/${encodeURIComponent(params.id)}/restore`,
      );
      return response.data;
    },
    onSuccess: (data) => {
      const label = TRASH_ENTITY_META[data.entity].label;
      toast({
        variant: 'success',
        title: `${label} restored`,
        description: data.balanceUpdated
          ? `"${data.title}" was restored and account balances were updated.`
          : `"${data.title}" is back in your active records.`,
      });
      void queryClient.invalidateQueries({ queryKey: TRASH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['income'] });
      void queryClient.invalidateQueries({ queryKey: ['networth'] });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Could not restore record',
        description: error.message || 'Please try again.',
      });
    },
  });
}

export function useDeleteTrashForeverMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (params: { entity: TrashEntityType; id: string }) => {
      const response = await http.delete<TrashDeleteResultDTO>(
        `${API_ROUTES.TRASH}/${encodeURIComponent(params.entity)}/${encodeURIComponent(params.id)}`,
      );
      return response.data;
    },
    onSuccess: (data) => {
      const label = TRASH_ENTITY_META[data.entity].label;
      toast({
        variant: 'info',
        title: `${label} permanently deleted`,
        description: 'This record has been removed permanently and cannot be recovered.',
      });
      void queryClient.invalidateQueries({ queryKey: TRASH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Permanent delete failed',
        description: error.message || 'Please try again.',
      });
    },
  });
}

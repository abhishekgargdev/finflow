'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_ROUTES } from '@/constants/routes';
import type { NetWorthHistoryRange } from '@/constants/networth';
import { useToast } from '@/components/ui/toast';
import { http } from '@/lib/http';
import type { PaginationMeta } from '@/types/api';
import type {
  AssetAiValuationReviewDTO,
  AssetDTO,
  CreateAssetInput,
  CreateLiabilityInput,
  LiabilityDTO,
  ListAssetsQuery,
  ListLiabilitiesQuery,
  NetWorthHistoryDTO,
  NetWorthHistoryPointDTO,
  NetWorthSummaryDTO,
  RecordAssetValuationInput,
  UpdateAssetInput,
  UpdateLiabilityInput,
} from './schema';

export const NET_WORTH_QUERY_KEYS = {
  all: ['networth'] as const,
  summary: () => [...NET_WORTH_QUERY_KEYS.all, 'summary'] as const,
  history: (range: NetWorthHistoryRange) => [...NET_WORTH_QUERY_KEYS.all, 'history', range] as const,
  assets: (params: Partial<ListAssetsQuery>) => [...NET_WORTH_QUERY_KEYS.all, 'assets', params] as const,
  assetDetail: (id: string | null) => [...NET_WORTH_QUERY_KEYS.all, 'asset', id] as const,
  liabilities: (params: Partial<ListLiabilitiesQuery>) =>
    [...NET_WORTH_QUERY_KEYS.all, 'liabilities', params] as const,
};

function buildQueryParams(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export function useNetWorthSummaryQuery() {
  return useQuery({
    queryKey: NET_WORTH_QUERY_KEYS.summary(),
    queryFn: async ({ signal }) => {
      const res = await http.get<NetWorthSummaryDTO>(API_ROUTES.NET_WORTH, { signal });
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useNetWorthHistoryQuery(range: NetWorthHistoryRange) {
  return useQuery({
    queryKey: NET_WORTH_QUERY_KEYS.history(range),
    queryFn: async ({ signal }) => {
      const res = await http.get<NetWorthHistoryDTO>(
        `${API_ROUTES.NET_WORTH_HISTORY}?range=${range}`,
        { signal },
      );
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useCaptureNetWorthSnapshotMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await http.post<{ point: NetWorthHistoryPointDTO; created: boolean }>(
        API_ROUTES.NET_WORTH_HISTORY,
        {},
      );
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'success',
        title: data.created ? 'Monthly snapshot recorded' : 'Current month snapshot updated',
        description: `Saved net worth snapshot for ${data.point.label}.`,
      });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Could not record snapshot', description: err.message });
    },
  });
}

export function useAssetsQuery(params: Partial<ListAssetsQuery> = {}) {
  return useQuery({
    queryKey: NET_WORTH_QUERY_KEYS.assets(params),
    queryFn: async ({ signal }) => {
      const qs = buildQueryParams({
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        type: params.type,
        search: params.search,
        needsRevaluation: params.needsRevaluation,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      });
      const res = await http.get<AssetDTO[]>(`${API_ROUTES.ASSETS}${qs}`, { signal });
      return {
        items: res.data,
        pagination: (res.meta?.pagination as PaginationMeta | undefined) ?? {
          page: 1,
          limit: 25,
          total: res.data.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    },
    staleTime: 30_000,
  });
}

export function useAssetDetailQuery(id: string | null) {
  return useQuery({
    queryKey: NET_WORTH_QUERY_KEYS.assetDetail(id),
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      const res = await http.get<AssetDTO>(`${API_ROUTES.ASSETS}/${id}`, { signal });
      return res.data;
    },
  });
}

export function useCreateAssetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateAssetInput) => {
      const res = await http.post<AssetDTO>(API_ROUTES.ASSETS, input);
      return res.data;
    },
    onSuccess: (asset) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ variant: 'success', title: 'Asset added', description: `${asset.name} added to your net worth.` });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to add asset', description: err.message });
    },
  });
}

export function useUpdateAssetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateAssetInput }) => {
      const res = await http.patch<AssetDTO>(`${API_ROUTES.ASSETS}/${id}`, input);
      return res.data;
    },
    onSuccess: (asset) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ variant: 'success', title: 'Asset updated', description: `${asset.name} saved.` });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to update asset', description: err.message });
    },
  });
}

export function useRecordAssetValuationMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: RecordAssetValuationInput }) => {
      const res = await http.post<AssetDTO>(`${API_ROUTES.ASSETS}/${id}/valuations`, input);
      return res.data;
    },
    onSuccess: (asset) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'success',
        title: 'Valuation recorded',
        description: `Updated valuation history for ${asset.name}.`,
      });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to record valuation', description: err.message });
    },
  });
}

export function useDeleteAssetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (asset: { id: string; name: string }) => {
      await http.delete<{ id: string; deleted: boolean }>(`${API_ROUTES.ASSETS}/${asset.id}`);
      return asset;
    },
    onSuccess: (deleted) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'info',
        title: 'Asset removed',
        description: `${deleted.name} was removed from net worth.`,
        actionLabel: 'Undo',
        onAction: () => {
          void http
            .patch<AssetDTO>(`${API_ROUTES.ASSETS}/${deleted.id}`, { restore: true })
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
              void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
              toast({ variant: 'success', title: 'Asset restored' });
            });
        },
      });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to delete asset', description: err.message });
    },
  });
}

export function useAssetAiValuationReviewMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.post<AssetAiValuationReviewDTO>(
        `${API_ROUTES.ASSETS}/${id}/ai-review`,
        {},
      );
      return res.data;
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'AI review unavailable', description: err.message });
    },
  });
}

export function useLiabilitiesQuery(params: Partial<ListLiabilitiesQuery> = {}) {
  return useQuery({
    queryKey: NET_WORTH_QUERY_KEYS.liabilities(params),
    queryFn: async ({ signal }) => {
      const qs = buildQueryParams({
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        type: params.type,
        search: params.search,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      });
      const res = await http.get<LiabilityDTO[]>(`${API_ROUTES.LIABILITIES}${qs}`, { signal });
      return {
        items: res.data,
        pagination: (res.meta?.pagination as PaginationMeta | undefined) ?? {
          page: 1,
          limit: 25,
          total: res.data.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    },
    staleTime: 30_000,
  });
}

export function useCreateLiabilityMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateLiabilityInput) => {
      const res = await http.post<LiabilityDTO>(API_ROUTES.LIABILITIES, input);
      return res.data;
    },
    onSuccess: (liab) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'success',
        title: 'Liability added',
        description: `${liab.name} recorded.`,
      });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to add liability', description: err.message });
    },
  });
}

export function useUpdateLiabilityMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateLiabilityInput }) => {
      const res = await http.patch<LiabilityDTO>(`${API_ROUTES.LIABILITIES}/${id}`, input);
      return res.data;
    },
    onSuccess: (liab) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ variant: 'success', title: 'Liability updated', description: `${liab.name} saved.` });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to update liability', description: err.message });
    },
  });
}

export function useDeleteLiabilityMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (liability: { id: string; name: string }) => {
      await http.delete<{ id: string; deleted: boolean }>(
        `${API_ROUTES.LIABILITIES}/${liability.id}`,
      );
      return liability;
    },
    onSuccess: (deleted) => {
      void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'info',
        title: 'Liability removed',
        description: `${deleted.name} was removed from net worth.`,
        actionLabel: 'Undo',
        onAction: () => {
          void http
            .patch<LiabilityDTO>(`${API_ROUTES.LIABILITIES}/${deleted.id}`, { restore: true })
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: NET_WORTH_QUERY_KEYS.all });
              void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
              toast({ variant: 'success', title: 'Liability restored' });
            });
        },
      });
    },
    onError: (err: Error) => {
      toast({ variant: 'error', title: 'Failed to delete liability', description: err.message });
    },
  });
}

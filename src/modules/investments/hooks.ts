'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import type { PriceChartRange } from '@/constants/investments';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  CreateHoldingInput,
  CreateInvestmentTransactionInput,
  HoldingAiAnalysisDTO,
  HoldingDetailDTO,
  HoldingDTO,
  InvestmentTransactionDTO,
  MarketNewsItemDTO,
  PortfolioSummaryDTO,
  UpdateHoldingInput,
  WatchlistAddInput,
  WatchlistItemDTO,
} from '@/modules/investments/schema';

export const investmentKeys = {
  all: ['investments'] as const,
  portfolio: () => [...investmentKeys.all, 'portfolio'] as const,
  holdingDetail: (id: string, range: PriceChartRange) =>
    [...investmentKeys.all, 'detail', id, range] as const,
  watchlist: () => [...investmentKeys.all, 'watchlist'] as const,
  news: (symbol?: string) => [...investmentKeys.all, 'news', symbol ?? 'all'] as const,
};

export function usePortfolioQuery() {
  return useQuery({
    queryKey: investmentKeys.portfolio(),
    queryFn: async () => {
      const res = await http.get<PortfolioSummaryDTO>(API_ROUTES.INVESTMENTS_PORTFOLIO);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useHoldingDetailQuery(id: string, range: PriceChartRange) {
  return useQuery({
    queryKey: investmentKeys.holdingDetail(id, range),
    queryFn: async () => {
      const res = await http.get<HoldingDetailDTO>(
        `${API_ROUTES.INVESTMENTS_HOLDINGS}/${encodeURIComponent(id)}`,
        { params: { range } },
      );
      return res.data;
    },
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

export function useWatchlistQuery() {
  return useQuery({
    queryKey: investmentKeys.watchlist(),
    queryFn: async () => {
      const res = await http.get<WatchlistItemDTO[]>(API_ROUTES.INVESTMENTS_WATCHLIST);
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useInvestmentNewsQuery(symbol?: string, limit = 12) {
  return useQuery({
    queryKey: investmentKeys.news(symbol),
    queryFn: async () => {
      const res = await http.get<MarketNewsItemDTO[]>(API_ROUTES.INVESTMENTS_NEWS, {
        params: { ...(symbol ? { symbol } : {}), limit },
      });
      return res.data;
    },
    staleTime: 5 * 60_000,
  });
}

export function useRefreshPortfolioMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await http.get<PortfolioSummaryDTO>(API_ROUTES.INVESTMENTS_PORTFOLIO, {
        params: { refresh: 'true' },
      });
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(investmentKeys.portfolio(), data);
      toast({ title: 'Market prices refreshed', variant: 'success' });
    },
    onError: (err: Error) => {
      toast({ title: 'Could not refresh prices', description: err.message, variant: 'error' });
    },
  });
}

export function useCreateHoldingMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateHoldingInput) => {
      const res = await http.post<HoldingDTO>(API_ROUTES.INVESTMENTS_HOLDINGS, input);
      return res.data;
    },
    onSuccess: (holding) => {
      void qc.invalidateQueries({ queryKey: investmentKeys.all });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      toast({ title: `${holding.symbol} added to portfolio`, variant: 'success' });
    },
    onError: (err: Error) => {
      toast({ title: 'Failed to add holding', description: err.message, variant: 'error' });
    },
  });
}

export function useUpdateHoldingMutation(holdingId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateHoldingInput) => {
      const res = await http.patch<HoldingDTO>(
        `${API_ROUTES.INVESTMENTS_HOLDINGS}/${encodeURIComponent(holdingId)}`,
        input,
      );
      return res.data;
    },
    onSuccess: (holding) => {
      void qc.invalidateQueries({ queryKey: investmentKeys.all });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ title: `${holding.symbol} updated`, variant: 'success' });
    },
    onError: (err: Error) => {
      toast({ title: 'Failed to update holding', description: err.message, variant: 'error' });
    },
  });
}

export function useDeleteHoldingMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (holdingId: string) => {
      const res = await http.delete<{ id: string }>(
        `${API_ROUTES.INVESTMENTS_HOLDINGS}/${encodeURIComponent(holdingId)}`,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: investmentKeys.all });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ title: 'Holding removed from portfolio', variant: 'info' });
    },
    onError: (err: Error) => {
      toast({ title: 'Could not delete holding', description: err.message, variant: 'error' });
    },
  });
}

export function useRecordInvestmentTxMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateInvestmentTransactionInput) => {
      const res = await http.post<{
        transaction: InvestmentTransactionDTO;
        holding: HoldingDTO;
      }>(API_ROUTES.INVESTMENTS_TRANSACTIONS, input);
      return res.data;
    },
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: investmentKeys.all });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      void qc.invalidateQueries({ queryKey: ['income'] });
      toast({
        title: `${data.transaction.type.toUpperCase()} recorded for ${data.holding.symbol}`,
        variant: 'success',
      });
    },
    onError: (err: Error) => {
      toast({ title: 'Transaction failed', description: err.message, variant: 'error' });
    },
  });
}

export function useDeleteInvestmentTxMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (txId: string) => {
      const res = await http.delete<{ id: string }>(
        `${API_ROUTES.INVESTMENTS_TRANSACTIONS}/${encodeURIComponent(txId)}`,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: investmentKeys.all });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ title: 'Transaction removed & cost basis recalculated', variant: 'info' });
    },
    onError: (err: Error) => {
      toast({ title: 'Could not delete transaction', description: err.message, variant: 'error' });
    },
  });
}

export function useAddWatchlistMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: WatchlistAddInput) => {
      const res = await http.post<WatchlistItemDTO[]>(API_ROUTES.INVESTMENTS_WATCHLIST, input);
      return res.data;
    },
    onSuccess: (items) => {
      qc.setQueryData(investmentKeys.watchlist(), items);
      toast({ title: 'Added to watchlist', variant: 'success' });
    },
    onError: (err: Error) => {
      toast({ title: 'Could not add symbol', description: err.message, variant: 'error' });
    },
  });
}

export function useRemoveWatchlistMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (symbol: string) => {
      const res = await http.delete<WatchlistItemDTO[]>(API_ROUTES.INVESTMENTS_WATCHLIST, {
        params: { symbol },
      });
      return res.data;
    },
    onSuccess: (items) => {
      qc.setQueryData(investmentKeys.watchlist(), items);
      toast({ title: 'Removed from watchlist', variant: 'info' });
    },
    onError: (err: Error) => {
      toast({ title: 'Could not remove symbol', description: err.message, variant: 'error' });
    },
  });
}

export function useAnalyzeHoldingMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (holdingId: string) => {
      const res = await http.post<HoldingAiAnalysisDTO>(
        `${API_ROUTES.INVESTMENTS}/${encodeURIComponent(holdingId)}/analyze`,
        {},
      );
      return res.data;
    },
    onError: (err: Error) => {
      toast({ title: 'AI analysis unavailable', description: err.message, variant: 'error' });
    },
  });
}

export function useDismissInvestmentAlertsMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { alertIds?: string[]; markAll?: boolean }) => {
      const res = await http.patch<{ updated: number }>(API_ROUTES.INVESTMENTS_ALERTS, payload);
      return res.data;
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: investmentKeys.portfolio() });
      const prev = qc.getQueryData<PortfolioSummaryDTO>(investmentKeys.portfolio());
      if (prev) {
        const nextAlerts = payload.markAll
          ? []
          : prev.unreadAlerts.filter((a) => !payload.alertIds?.includes(a.id));
        qc.setQueryData<PortfolioSummaryDTO>(investmentKeys.portfolio(), {
          ...prev,
          unreadAlerts: nextAlerts,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(investmentKeys.portfolio(), ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: investmentKeys.portfolio() });
    },
  });
}

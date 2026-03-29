'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { INCOME_LIMITS } from '@/constants/income';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import { accountQueryKeys } from '@/modules/accounts/hooks';
import { categoryQueryKeys } from '@/modules/categories/hooks';
import type {
  BulkIncomeInput,
  BulkIncomeResult,
  CreateIncomeInput,
  IncomeDTO,
  IncomeSummaryResponse,
  ListIncomeQuery,
  UpdateIncomeInput,
} from '@/modules/income/schema';
import type { PaginationMeta } from '@/types/api';

export interface IncomeListResponse {
  items: IncomeDTO[];
  pagination: PaginationMeta;
}

export interface LastUsedIncomeDefaults {
  accountId: string;
  categoryId: string;
}

export const incomeQueryKeys = {
  all: ['income'] as const,
  list: (filters: Partial<ListIncomeQuery>) => ['income', 'list', filters] as const,
  detail: (id: string) => ['income', 'detail', id] as const,
  summary: (month?: string) => ['income', 'summary', month ?? 'current'] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function getLastUsedIncomeDefaults(): LastUsedIncomeDefaults | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(INCOME_LIMITS.LAST_USED_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastUsedIncomeDefaults>;
    if (typeof parsed.accountId === 'string' && typeof parsed.categoryId === 'string') {
      return { accountId: parsed.accountId, categoryId: parsed.categoryId };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastUsedIncomeDefaults(accountId: string, categoryId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      INCOME_LIMITS.LAST_USED_STORAGE_KEY,
      JSON.stringify({ accountId, categoryId }),
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function useIncomeListQuery(filters: Partial<ListIncomeQuery>) {
  return useQuery({
    queryKey: incomeQueryKeys.list(filters),
    queryFn: async () => {
      const result = await http.get<IncomeListResponse>(API_ROUTES.INCOME, {
        params: {
          from: filters.from,
          to: filters.to,
          accountId: filters.accountId,
          categoryId: filters.categoryId,
          tag: filters.tag,
          status: filters.status,
          isRecurring: filters.isRecurring,
          minAmount: filters.minAmount,
          maxAmount: filters.maxAmount,
          search: filters.search,
          sortBy: filters.sortBy,
          sortOrder: filters.sortOrder,
          page: filters.page,
          limit: filters.limit,
        },
      });
      return result.data;
    },
  });
}

export function useIncomeSummaryQuery(month?: string) {
  return useQuery({
    queryKey: incomeQueryKeys.summary(month),
    queryFn: async () => {
      const result = await http.get<IncomeSummaryResponse>(API_ROUTES.INCOME_SUMMARY, {
        params: month ? { month } : undefined,
      });
      return result.data;
    },
  });
}

export function useCreateIncomeMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateIncomeInput) => {
      const result = await http.post<IncomeDTO>(API_ROUTES.INCOME, input);
      return result.data;
    },
    onSuccess: (created) => {
      saveLastUsedIncomeDefaults(created.accountId, created.categoryId);
      queryClient.invalidateQueries({ queryKey: incomeQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Income recorded',
        description: `"${created.title}" has been added and account balance updated.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not add income',
        description: getErrorMessage(error, 'Please verify the details and try again.'),
      });
    },
  });
}

export function useUpdateIncomeMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateIncomeInput }) => {
      const result = await http.patch<IncomeDTO>(`${API_ROUTES.INCOME}/${id}`, input);
      return result.data;
    },
    onSuccess: (updated, variables) => {
      queryClient.invalidateQueries({ queryKey: incomeQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'success',
        title: variables.input.restore ? 'Income restored' : 'Income updated',
        description: `"${updated.title}" has been ${variables.input.restore ? 'restored' : 'saved'}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update income',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useDeleteIncomeMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, title }: { id: string; title: string }) => {
      await http.delete<{ id: string; deleted: boolean }>(`${API_ROUTES.INCOME}/${id}`);
      return { id, title };
    },
    onSuccess: ({ id, title }) => {
      queryClient.invalidateQueries({ queryKey: incomeQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'info',
        title: 'Income deleted',
        description: `"${title}" was removed and account balance adjusted.`,
        actionLabel: 'Undo',
        onAction: () => {
          void http
            .patch<IncomeDTO>(`${API_ROUTES.INCOME}/${id}`, { restore: true })
            .then(() => {
              queryClient.invalidateQueries({ queryKey: incomeQueryKeys.all });
              queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
              queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
              toast({
                variant: 'success',
                title: 'Income restored',
                description: `"${title}" and its account balance credit were restored.`,
              });
            })
            .catch(() => {
              toast({
                variant: 'error',
                title: 'Could not undo delete',
                description: 'Please refresh and try again.',
              });
            });
        },
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete income',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useBulkIncomeMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: BulkIncomeInput) => {
      const result = await http.post<BulkIncomeResult>(API_ROUTES.INCOME_BULK, input);
      return result.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: incomeQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'success',
        title:
          result.action === 'delete'
            ? `Deleted ${result.affectedCount} income entries`
            : `Updated category on ${result.affectedCount} entries`,
        description:
          result.action === 'delete'
            ? 'Affected account balances were adjusted atomically.'
            : 'Categories updated across all selected entries.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Bulk action failed',
        description: getErrorMessage(error, 'Could not complete bulk action.'),
      });
    },
  });
}

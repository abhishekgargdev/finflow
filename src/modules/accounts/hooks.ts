'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import type { AccountType } from '@/constants/accounts';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import type {
  AccountDetailResponse,
  AccountDTO,
  AccountsOverviewResponse,
  AdjustBalanceInput,
  BalanceAdjustmentDTO,
  CreateAccountInput,
  DeleteAccountResult,
  ReconcileAccountInput,
  ReconciliationResult,
  TransferAccountsInput,
  TransferDTO,
  UpdateAccountInput,
} from '@/modules/accounts/schema';

export const accountQueryKeys = {
  all: ['accounts'] as const,
  list: (params: { type?: AccountType; includeArchived?: boolean; search?: string }) =>
    ['accounts', 'list', params] as const,
  detail: (id: string) => ['accounts', 'detail', id] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function useAccountsQuery(
  params: { type?: AccountType; includeArchived?: boolean; search?: string } = {},
) {
  return useQuery({
    queryKey: accountQueryKeys.list(params),
    queryFn: async () => {
      const result = await http.get<AccountsOverviewResponse>(API_ROUTES.ACCOUNTS, {
        params: {
          type: params.type,
          includeArchived: params.includeArchived,
          search: params.search || undefined,
          limit: 100,
        },
      });
      return result.data;
    },
  });
}

export function useAccountDetailQuery(accountId: string) {
  return useQuery({
    queryKey: accountQueryKeys.detail(accountId),
    enabled: Boolean(accountId),
    queryFn: async () => {
      const result = await http.get<AccountDetailResponse>(`${API_ROUTES.ACCOUNTS}/${accountId}`);
      return result.data;
    },
  });
}

export function useCreateAccountMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateAccountInput) => {
      const result = await http.post<AccountDTO>(API_ROUTES.ACCOUNTS, input);
      return result.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Account created',
        description: `"${created.name}" added to your workspace.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not create account',
        description: getErrorMessage(error, 'Please verify account details and try again.'),
      });
    },
  });
}

export function useUpdateAccountMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateAccountInput }) => {
      const result = await http.patch<AccountDTO>(`${API_ROUTES.ACCOUNTS}/${id}`, input);
      return result.data;
    },
    onMutate: async ({ id, input }) => {
      if (input.isArchived === undefined) return {};
      await queryClient.cancelQueries({ queryKey: accountQueryKeys.all });
      const previous = queryClient.getQueriesData<AccountsOverviewResponse>({
        queryKey: ['accounts', 'list'],
      });

      queryClient.setQueriesData<AccountsOverviewResponse>(
        { queryKey: ['accounts', 'list'] },
        (current) => {
          if (!current) return current;
          return {
            ...current,
            accounts: current.accounts.map((acc) =>
              acc.id === id ? { ...acc, isArchived: Boolean(input.isArchived) } : acc,
            ),
          };
        },
      );

      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        variant: 'error',
        title: 'Update failed',
        description: getErrorMessage(error, 'Could not update account.'),
      });
    },
    onSuccess: (updated, variables) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      toast({
        variant: 'success',
        title: variables.input.restore
          ? 'Account restored'
          : variables.input.isArchived !== undefined
            ? variables.input.isArchived
              ? 'Account archived'
              : 'Account unarchived'
            : 'Account updated',
        description: `"${updated.name}" saved.`,
      });
    },
  });
}

export function useDeleteAccountMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const updateMutation = useUpdateAccountMutation();

  return useMutation({
    mutationFn: async (params: { id: string; name: string; archiveOnly?: boolean }) => {
      const result = await http.delete<DeleteAccountResult>(
        `${API_ROUTES.ACCOUNTS}/${params.id}`,
        { params: { archiveOnly: params.archiveOnly } },
      );
      return result.data;
    },
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      if (result.action === 'archived') {
        toast({
          variant: 'info',
          title: 'Account archived instead of deleted',
          description:
            result.linkedRecordsCount > 0
              ? `"${variables.name}" has ${result.linkedRecordsCount} linked record(s), so it was archived to preserve ledger integrity.`
              : `"${variables.name}" has been archived.`,
        });
        return;
      }

      toast({
        variant: 'success',
        title: 'Account deleted',
        description: `"${variables.name}" was removed.`,
        actionLabel: 'Undo',
        onAction: () => {
          updateMutation.mutate({ id: result.accountId, input: { restore: true } });
        },
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not remove account',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useTransferMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: TransferAccountsInput) => {
      const result = await http.post<{
        transfer: TransferDTO;
        fromAccount: AccountDTO;
        toAccount: AccountDTO;
      }>(API_ROUTES.ACCOUNTS_TRANSFER, input);
      return result.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Transfer completed',
        description: `${formatMoney(data.transfer.amountMinor, { currency: data.transfer.currency })} moved from ${data.fromAccount.name} to ${data.toAccount.name}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Transfer failed',
        description: getErrorMessage(error, 'Could not complete account transfer.'),
      });
    },
  });
}

export function useAdjustBalanceMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ accountId, input }: { accountId: string; input: AdjustBalanceInput }) => {
      const result = await http.post<{
        account: AccountDTO;
        adjustment: BalanceAdjustmentDTO;
      }>(`${API_ROUTES.ACCOUNTS}/${accountId}/adjust`, input);
      return result.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Balance adjusted',
        description: `${data.account.name} updated to ${formatMoney(data.account.currentBalance, { currency: data.account.currency })}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Adjustment failed',
        description: getErrorMessage(error, 'Could not adjust account balance.'),
      });
    },
  });
}

export function useReconcileAccountMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      accountId,
      input,
    }: {
      accountId: string;
      input: ReconcileAccountInput;
    }) => {
      const result = await http.post<ReconciliationResult>(
        `${API_ROUTES.ACCOUNTS}/${accountId}/reconcile`,
        input,
      );
      return result.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
      toast({
        variant: result.isReconciled ? 'success' : 'warning',
        title: result.appliedFix
          ? 'Balance reconciled'
          : result.isReconciled
            ? 'Ledger verified'
            : 'Discrepancy detected',
        description: result.appliedFix
          ? 'Stored balance now matches the derived transaction ledger.'
          : result.isReconciled
            ? 'Opening balance, transactions, transfers, and adjustments match exactly.'
            : 'Click Apply Reconciled Balance to synchronize.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Reconciliation failed',
        description: getErrorMessage(error, 'Could not reconcile account.'),
      });
    },
  });
}

export function useReorderAccountsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (orderedIds: string[]) => {
      const result = await http.patch<{ count: number }>(API_ROUTES.ACCOUNTS_REORDER, {
        orderedIds,
      });
      return result.data;
    },
    onMutate: async (orderedIds) => {
      await queryClient.cancelQueries({ queryKey: accountQueryKeys.all });
      const previous = queryClient.getQueriesData<AccountsOverviewResponse>({
        queryKey: ['accounts', 'list'],
      });

      const orderIndex = new Map(orderedIds.map((id, idx) => [id, idx + 1]));

      queryClient.setQueriesData<AccountsOverviewResponse>(
        { queryKey: ['accounts', 'list'] },
        (current) => {
          if (!current) return current;
          const reordered = [...current.accounts].sort((a, b) => {
            const idxA = orderIndex.get(a.id) ?? a.sortOrder;
            const idxB = orderIndex.get(b.id) ?? b.sortOrder;
            return idxA - idxB;
          });
          return {
            ...current,
            accounts: reordered.map((acc, index) => ({ ...acc, sortOrder: index + 1 })),
          };
        },
      );

      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        variant: 'error',
        title: 'Reorder failed',
        description: getErrorMessage(error, 'Restored previous account order.'),
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
    },
  });
}

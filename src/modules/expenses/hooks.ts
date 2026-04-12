'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import type { StoredReceiptResult } from '@/lib/storage';
import { accountQueryKeys } from '@/modules/accounts/hooks';
import { categoryQueryKeys } from '@/modules/categories/hooks';
import type {
  BudgetAlertEventDTO,
  BudgetsOverviewResponse,
  BudgetWithProgressDTO,
  BulkExpensesInput,
  BulkExpensesResult,
  CategorySuggestionDTO,
  CreateBudgetInput,
  CreateExpenseInput,
  ExpenseDTO,
  ExpenseMutationResult,
  ExpenseSummaryResponse,
  ListExpensesQuery,
  SmartParsedExpenseDTO,
  SmartParseExpenseInput,
  SubscriptionsOverviewResponse,
  UpdateBudgetInput,
  UpdateExpenseInput,
} from '@/modules/expenses/schema';
import type { PaginationMeta } from '@/types/api';

const LAST_EXPENSE_PREFS_KEY = 'finflow:expenses:last-used';

export interface LastUsedExpenseDefaults {
  accountId: string;
  categoryId: string;
  paymentMethod: string;
}

export function getLastUsedExpenseDefaults(): LastUsedExpenseDefaults | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_EXPENSE_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastUsedExpenseDefaults>;
    if (typeof parsed.accountId === 'string' && typeof parsed.categoryId === 'string') {
      return {
        accountId: parsed.accountId,
        categoryId: parsed.categoryId,
        paymentMethod: typeof parsed.paymentMethod === 'string' ? parsed.paymentMethod : 'upi',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastUsedExpenseDefaults(defaults: LastUsedExpenseDefaults): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_EXPENSE_PREFS_KEY, JSON.stringify(defaults));
  } catch {
    // Ignore storage quota errors
  }
}

export const expenseQueryKeys = {
  all: ['expenses'] as const,
  list: (params: Partial<ListExpensesQuery>) => ['expenses', 'list', params] as const,
  summary: (month?: string) => ['expenses', 'summary', month ?? 'current'] as const,
  subscriptions: ['expenses', 'subscriptions'] as const,
  suggestCategory: (merchant: string) =>
    ['expenses', 'suggest-category', merchant.trim().toLowerCase()] as const,
};

export const budgetQueryKeys = {
  all: ['budgets'] as const,
  overview: (month?: string) => ['budgets', 'overview', month ?? 'current'] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

function invalidateExpenseGraph(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: expenseQueryKeys.all });
  queryClient.invalidateQueries({ queryKey: budgetQueryKeys.all });
  queryClient.invalidateQueries({ queryKey: accountQueryKeys.all });
  queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
}

function showBudgetAlertToasts(
  toast: ReturnType<typeof useToast>['toast'],
  alerts: readonly BudgetAlertEventDTO[],
) {
  for (const alert of alerts) {
    toast({
      variant: alert.level === 'exceeded' ? 'error' : 'warning',
      title:
        alert.level === 'exceeded'
          ? `Budget exceeded: ${alert.label}`
          : `Budget alert: ${alert.label} at ${Math.round(alert.percentUsed)}%`,
      description: alert.emailSent
        ? 'An alert email was also dispatched to your inbox.'
        : 'Review your monthly spending caps in the Budgets tab.',
    });
  }
}

export function useExpensesListQuery(params: Partial<ListExpensesQuery> = {}) {
  return useQuery({
    queryKey: expenseQueryKeys.list(params),
    queryFn: async (): Promise<{ items: ExpenseDTO[]; pagination: PaginationMeta }> => {
      const result = await http.get<ExpenseDTO[]>(API_ROUTES.EXPENSES, {
        params: {
          from: params.from,
          to: params.to,
          accountId: params.accountId,
          categoryId: params.categoryId,
          subCategoryId: params.subCategoryId,
          paymentMethod: params.paymentMethod,
          tag: params.tag,
          isRecurring: params.isRecurring !== undefined ? String(params.isRecurring) : undefined,
          isSplit: params.isSplit !== undefined ? String(params.isSplit) : undefined,
          minAmount: params.minAmount,
          maxAmount: params.maxAmount,
          search: params.search || undefined,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
          page: params.page,
          limit: params.limit,
        },
      });
      return {
        items: result.data,
        pagination: result.meta.pagination ?? {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          total: result.data.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    },
  });
}

export function useExpenseSummaryQuery(month?: string) {
  return useQuery({
    queryKey: expenseQueryKeys.summary(month),
    queryFn: async () => {
      const result = await http.get<ExpenseSummaryResponse>(API_ROUTES.EXPENSES_SUMMARY, {
        params: { month },
      });
      return result.data;
    },
  });
}

export function useSubscriptionsQuery() {
  return useQuery({
    queryKey: expenseQueryKeys.subscriptions,
    queryFn: async () => {
      const result = await http.get<SubscriptionsOverviewResponse>(
        API_ROUTES.EXPENSES_SUBSCRIPTIONS,
      );
      return result.data;
    },
  });
}

export function useMerchantCategorySuggestionQuery(merchant: string, enabled = true) {
  const trimmed = merchant.trim();
  return useQuery({
    queryKey: expenseQueryKeys.suggestCategory(trimmed),
    enabled: enabled && trimmed.length >= 2,
    staleTime: 60_000,
    queryFn: async () => {
      const result = await http.get<CategorySuggestionDTO>(API_ROUTES.EXPENSES_SUGGEST_CATEGORY, {
        params: { merchant: trimmed },
      });
      return result.data;
    },
  });
}

export function useCreateExpenseMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateExpenseInput) => {
      const result = await http.post<ExpenseMutationResult>(API_ROUTES.EXPENSES, input);
      return result.data;
    },
    onSuccess: (created) => {
      saveLastUsedExpenseDefaults({
        accountId: created.expense.accountId,
        categoryId: created.expense.categoryId,
        paymentMethod: created.expense.paymentMethod,
      });
      invalidateExpenseGraph(queryClient);
      toast({
        variant: 'success',
        title: 'Expense recorded',
        description: `${created.expense.merchant} · ${formatMoney(created.expense.amount, { currency: created.expense.currency })}`,
      });
      showBudgetAlertToasts(toast, created.budgetAlerts);
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save expense',
        description: getErrorMessage(error, 'Please verify the details and try again.'),
      });
    },
  });
}

export function useUpdateExpenseMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateExpenseInput }) => {
      const result = await http.patch<ExpenseMutationResult>(`${API_ROUTES.EXPENSES}/${id}`, input);
      return result.data;
    },
    onSuccess: (updated, variables) => {
      invalidateExpenseGraph(queryClient);
      toast({
        variant: 'success',
        title: variables.input.restore ? 'Expense restored' : 'Expense updated',
        description: `${updated.expense.merchant} · ${formatMoney(updated.expense.amount, { currency: updated.expense.currency })}`,
      });
      showBudgetAlertToasts(toast, updated.budgetAlerts);
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update expense',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useDeleteExpenseMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const updateMutation = useUpdateExpenseMutation();

  return useMutation({
    mutationFn: async (params: { id: string; merchant: string }) => {
      const result = await http.delete<{ id: string; merchant: string }>(
        `${API_ROUTES.EXPENSES}/${params.id}`,
      );
      return result.data;
    },
    onSuccess: (removed, variables) => {
      invalidateExpenseGraph(queryClient);
      toast({
        variant: 'success',
        title: 'Expense deleted',
        description: `"${variables.merchant}" removed and account balance restored.`,
        actionLabel: 'Undo',
        onAction: () => {
          updateMutation.mutate({ id: removed.id, input: { restore: true } });
        },
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete expense',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useBulkExpensesMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: BulkExpensesInput) => {
      const result = await http.post<BulkExpensesResult>(API_ROUTES.EXPENSES_BULK, input);
      return result.data;
    },
    onSuccess: (res) => {
      invalidateExpenseGraph(queryClient);
      toast({
        variant: 'success',
        title: res.action === 'delete' ? 'Expenses deleted' : 'Categories updated',
        description:
          res.action === 'delete'
            ? `${res.affectedCount} expense(s) removed and balances restored.`
            : `${res.affectedCount} expense(s) moved to the selected category.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Bulk action failed',
        description: getErrorMessage(error, 'Could not complete bulk operation.'),
      });
    },
  });
}

export function useSmartParseExpenseMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: SmartParseExpenseInput) => {
      const result = await http.post<SmartParsedExpenseDTO>(API_ROUTES.EXPENSES_PARSE, input, {
        timeoutMs: 25_000,
      });
      return result.data;
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Smart Add could not parse text',
        description: getErrorMessage(error, 'Try e.g. "Swiggy 450 yesterday".'),
      });
    },
  });
}

export function useUploadReceiptMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const result = await http.postFormData<StoredReceiptResult>(
        API_ROUTES.EXPENSES_RECEIPTS,
        formData,
        { timeoutMs: 25_000 },
      );
      return result.data;
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Receipt upload failed',
        description: getErrorMessage(error, 'Upload a JPEG, PNG, WebP, or PDF receipt under 10 MB.'),
      });
    },
  });
}

export function useBudgetsOverviewQuery(month?: string) {
  return useQuery({
    queryKey: budgetQueryKeys.overview(month),
    queryFn: async () => {
      const result = await http.get<BudgetsOverviewResponse>(API_ROUTES.BUDGETS, {
        params: { month },
      });
      return result.data;
    },
  });
}

export function useCreateBudgetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateBudgetInput) => {
      const result = await http.post<BudgetWithProgressDTO>(API_ROUTES.BUDGETS, input);
      return result.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: budgetQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Budget created',
        description: `${created.label} cap set with ${created.alertThreshold}% alert threshold.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not create budget',
        description: getErrorMessage(error, 'Please verify the budget details.'),
      });
    },
  });
}

export function useUpdateBudgetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateBudgetInput }) => {
      const result = await http.patch<BudgetWithProgressDTO>(`${API_ROUTES.BUDGETS}/${id}`, input);
      return result.data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: budgetQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Budget updated',
        description: `${updated.label} monthly limit updated.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update budget',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useDeleteBudgetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (params: { id: string; label: string }) => {
      const result = await http.delete<{ id: string }>(`${API_ROUTES.BUDGETS}/${params.id}`);
      return result.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: budgetQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Budget removed',
        description: `"${variables.label}" monthly cap deleted.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete budget',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

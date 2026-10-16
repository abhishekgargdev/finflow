'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  BillDTO,
  BillPaymentDTO,
  BillsInsightsDTO,
  BillsListResponseDTO,
  BillsQueryInput,
  CalendarResponseDTO,
  CreateBillInput,
  PayBillInput,
  RescheduleCalendarEventInput,
  SkipOrSnoozeBillInput,
  UpdateBillInput,
} from './schema';

export const BILLS_QUERY_KEYS = {
  all: ['bills'] as const,
  list: (filters: Partial<BillsQueryInput>) => ['bills', 'list', filters] as const,
  detail: (id: string) => ['bills', 'detail', id] as const,
  insights: (includeAi: boolean) => ['bills', 'insights', includeAi] as const,
  calendar: (from: string, to: string, kindsKey: string) =>
    ['calendar', from, to, kindsKey] as const,
};

function buildBillsQueryString(filters: Partial<BillsQueryInput>): string {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  if (filters.type) params.set('type', filters.type);
  if (filters.status) params.set('status', filters.status);
  if (filters.frequency) params.set('frequency', filters.frequency);
  if (filters.dueFilter && filters.dueFilter !== 'all') params.set('dueFilter', filters.dueFilter);
  if (filters.search) params.set('search', filters.search);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.sortOrder) params.set('sortOrder', filters.sortOrder);
  const qs = params.toString();
  return qs ? `${API_ROUTES.BILLS}?${qs}` : API_ROUTES.BILLS;
}

export function useBillsQuery(filters: Partial<BillsQueryInput> = {}) {
  return useQuery({
    queryKey: BILLS_QUERY_KEYS.list(filters),
    queryFn: async () => {
      const res = await http.get<BillsListResponseDTO>(buildBillsQueryString(filters));
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useBillsInsightsQuery(includeAi = false) {
  return useQuery({
    queryKey: BILLS_QUERY_KEYS.insights(includeAi),
    queryFn: async () => {
      const res = await http.get<BillsInsightsDTO>(
        `${API_ROUTES.BILLS_INSIGHTS}?includeAi=${includeAi ? 'true' : 'false'}`,
      );
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useCalendarQuery(from: string, to: string, kinds?: readonly string[]) {
  const kindsKey = kinds && kinds.length > 0 ? [...kinds].sort().join(',') : 'all';
  return useQuery({
    queryKey: BILLS_QUERY_KEYS.calendar(from, to, kindsKey),
    queryFn: async () => {
      const params = new URLSearchParams({ from, to });
      if (kinds && kinds.length > 0) {
        params.set('kinds', kinds.join(','));
      }
      const res = await http.get<CalendarResponseDTO>(
        `${API_ROUTES.CALENDAR}?${params.toString()}`,
      );
      return res.data;
    },
    enabled: Boolean(from && to),
    staleTime: 30_000,
  });
}

function useInvalidateAllBillCaches() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: BILLS_QUERY_KEYS.all });
    void queryClient.invalidateQueries({ queryKey: ['calendar'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['expenses'] });
    void queryClient.invalidateQueries({ queryKey: ['accounts'] });
  };
}

export function useCreateBillMutation() {
  const invalidate = useInvalidateAllBillCaches();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateBillInput) => {
      const res = await http.post<BillDTO>(API_ROUTES.BILLS, input);
      return res.data;
    },
    onSuccess: (bill) => {
      invalidate();
      toast({
        variant: 'success',
        title: 'Bill saved',
        description: `${bill.name} has been added to your schedule.`,
      });
    },
    onError: (err: Error) => {
      toast({
        variant: 'error',
        title: 'Could not save bill',
        description: err.message || 'Please check the form details and try again.',
      });
    },
  });
}

export function useUpdateBillMutation() {
  const invalidate = useInvalidateAllBillCaches();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateBillInput }) => {
      const res = await http.patch<BillDTO>(`${API_ROUTES.BILLS}/${id}`, data);
      return res.data;
    },
    onSuccess: (bill, vars) => {
      invalidate();
      toast({
        variant: 'success',
        title: vars.data.restore ? 'Bill restored' : 'Bill updated',
        description: `${bill.name} changes have been saved.`,
      });
    },
    onError: (err: Error) => {
      toast({
        variant: 'error',
        title: 'Could not update bill',
        description: err.message || 'Please try again.',
      });
    },
  });
}

export function useDeleteBillMutation() {
  const invalidate = useInvalidateAllBillCaches();
  const restoreMutation = useUpdateBillMutation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id }: { id: string; name: string }) => {
      await http.delete(`${API_ROUTES.BILLS}/${id}`);
    },
    onSuccess: (_data, variables) => {
      invalidate();
      toast({
        variant: 'success',
        title: 'Bill removed',
        description: `${variables.name} was moved out of active bills.`,
        actionLabel: 'Undo',
        onAction: () => {
          restoreMutation.mutate({ id: variables.id, data: { restore: true } });
        },
      });
    },
    onError: (err: Error) => {
      toast({
        variant: 'error',
        title: 'Could not delete bill',
        description: err.message || 'Please try again.',
      });
    },
  });
}

export function usePayBillMutation() {
  const invalidate = useInvalidateAllBillCaches();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: PayBillInput }) => {
      const res = await http.post<{ bill: BillDTO; payment: BillPaymentDTO; expenseId: string }>(
        `${API_ROUTES.BILLS}/${id}/pay`,
        data,
      );
      return res.data;
    },
    onSuccess: (result) => {
      invalidate();
      toast({
        variant: 'success',
        title: 'Marked as paid',
        description: `${result.bill.name} logged as an expense and account balance updated.`,
      });
    },
    onError: (err: Error) => {
      toast({
        variant: 'error',
        title: 'Payment failed',
        description: err.message || 'Please select a valid account and category.',
      });
    },
  });
}

export function useSkipOrSnoozeBillMutation() {
  const invalidate = useInvalidateAllBillCaches();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: SkipOrSnoozeBillInput }) => {
      const res = await http.post<{ bill: BillDTO; payment: BillPaymentDTO }>(
        `${API_ROUTES.BILLS}/${id}/skip`,
        data,
      );
      return res.data;
    },
    onSuccess: (result, vars) => {
      invalidate();
      toast({
        variant: 'success',
        title: vars.data.action === 'snooze' ? 'Bill snoozed' : 'Cycle skipped',
        description:
          vars.data.action === 'snooze'
            ? `${result.bill.name} reminder moved forward.`
            : `${result.bill.name} marked as skipped for this cycle.`,
      });
    },
    onError: (err: Error) => {
      toast({
        variant: 'error',
        title: 'Action failed',
        description: err.message || 'Could not update bill cycle.',
      });
    },
  });
}

export function useRescheduleCalendarBillMutation() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAllBillCaches();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: RescheduleCalendarEventInput) => {
      const res = await http.patch<{
        bill: BillDTO;
        originalDueDateKey: string;
        newDate: string;
      }>(API_ROUTES.CALENDAR, input);
      return res.data;
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ['calendar'] });
      const previous = queryClient.getQueriesData<CalendarResponseDTO>({
        queryKey: ['calendar'],
      });

      const targetNewDate = variables.newDueDate.slice(0, 10);
      const targetOriginalDate = variables.originalDueDate.slice(0, 10);

      queryClient.setQueriesData<CalendarResponseDTO>({ queryKey: ['calendar'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          events: old.events.map((ev) =>
            ev.sourceId === variables.billId && ev.originalDate === targetOriginalDate
              ? {
                  ...ev,
                  date: targetNewDate,
                  isRescheduled: targetNewDate !== ev.originalDate,
                }
              : ev,
          ),
        };
      });

      return { previous };
    },
    onSuccess: (result) => {
      invalidate();
      toast({
        variant: 'success',
        title: 'Due date rescheduled',
        description: `${result.bill.name} moved to ${result.newDate} for this cycle only.`,
      });
    },
    onError: (err: Error, _vars, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        variant: 'error',
        title: 'Could not reschedule',
        description: err.message || 'Restored original due date.',
      });
    },
  });
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { HttpClientError, http } from '@/lib/http';
import type {
  CreateLoanInput,
  ListLoansQuery,
  LoanDTO,
  LoanDetailDTO,
  LoanPaymentDTO,
  LoansSummaryDTO,
  PersonLedgerDTO,
  RecordLoanPaymentInput,
  SendLoanReminderInput,
  UpdateLoanInput,
} from '@/modules/loans/schema';
import type { PaginationMeta } from '@/types/api';

export const loansQueryKeys = {
  all: ['loans'] as const,
  list: (params: Partial<ListLoansQuery>) => ['loans', 'list', params] as const,
  summary: () => ['loans', 'summary'] as const,
  people: () => ['loans', 'people'] as const,
  detail: (id: string) => ['loans', 'detail', id] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useLoansListQuery(params: Partial<ListLoansQuery> = {}) {
  return useQuery({
    queryKey: loansQueryKeys.list(params),
    queryFn: async (): Promise<{ items: LoanDTO[]; pagination?: PaginationMeta }> => {
      const res = await http.get<LoanDTO[]>(API_ROUTES.LOANS, {
        params: {
          direction: params.direction,
          status: params.status,
          person: params.person,
          search: params.search,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
          page: params.page,
          limit: params.limit,
        },
      });
      return { items: res.data, pagination: res.meta.pagination };
    },
    staleTime: 30_000,
  });
}

export function useLoansSummaryQuery() {
  return useQuery({
    queryKey: loansQueryKeys.summary(),
    queryFn: async (): Promise<LoansSummaryDTO> => {
      const res = await http.get<LoansSummaryDTO>(API_ROUTES.LOANS_SUMMARY);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useLoansPeopleQuery() {
  return useQuery({
    queryKey: loansQueryKeys.people(),
    queryFn: async (): Promise<PersonLedgerDTO[]> => {
      const res = await http.get<PersonLedgerDTO[]>(API_ROUTES.LOANS_PEOPLE);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useLoanDetailQuery(loanId: string) {
  return useQuery({
    queryKey: loansQueryKeys.detail(loanId),
    enabled: Boolean(loanId),
    queryFn: async (): Promise<LoanDetailDTO> => {
      const res = await http.get<LoanDetailDTO>(`${API_ROUTES.LOANS}/${loanId}`);
      return res.data;
    },
    staleTime: 20_000,
  });
}

export function useCreateLoanMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateLoanInput) => {
      const res = await http.post<LoanDTO>(API_ROUTES.LOANS, input);
      return res.data;
    },
    onSuccess: (loan) => {
      queryClient.invalidateQueries({ queryKey: loansQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'success',
        title: loan.direction === 'lent' ? 'Lending record created' : 'Borrowing record created',
        description: `Tracked with ${loan.counterparty.name}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save loan',
        description: getErrorMessage(error, 'Please review the loan fields and try again.'),
      });
    },
  });
}

export function useUpdateLoanMutation(loanId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateLoanInput) => {
      const res = await http.patch<LoanDTO>(`${API_ROUTES.LOANS}/${loanId}`, input);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: loansQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ variant: 'success', title: 'Loan updated' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update loan',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useDeleteLoanMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (loanId: string) => {
      const res = await http.delete<{ id: string }>(`${API_ROUTES.LOANS}/${loanId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: loansQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ variant: 'success', title: 'Loan deleted' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete loan',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useRecordLoanPaymentMutation(loanId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: RecordLoanPaymentInput) => {
      const res = await http.post<{ payment: LoanPaymentDTO; loan: LoanDTO }>(
        `${API_ROUTES.LOANS}/${loanId}/payments`,
        input,
      );
      return res.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: loansQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['income'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        variant: 'success',
        title: result.loan.status === 'closed' ? 'Loan fully settled' : 'Payment recorded',
        description: result.payment.linkedTransactionKind
          ? `Synced with your ${result.payment.linkedTransactionKind} ledger and account balance.`
          : 'Outstanding balance updated.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not record payment',
        description: getErrorMessage(error, 'Please verify the payment amount and account.'),
      });
    },
  });
}

export function useDeleteLoanPaymentMutation(loanId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (paymentId: string) => {
      const res = await http.delete<{ deletedPaymentId: string; loan: LoanDTO }>(
        `${API_ROUTES.LOANS}/${loanId}/payments`,
        { params: { paymentId } },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: loansQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({ variant: 'success', title: 'Payment removed and balance recalculated' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not remove payment',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useSendLoanReminderMutation(loanId: string) {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: SendLoanReminderInput) => {
      const res = await http.post<{
        ownerEmailSent: boolean;
        counterpartyEmailSent: boolean;
        whatsAppReminderUrl: string;
      }>(`${API_ROUTES.LOANS}/${loanId}/remind`, input);
      return res.data;
    },
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: res.counterpartyEmailSent || res.ownerEmailSent ? 'Reminder email sent' : 'Reminder prepared',
        description:
          res.counterpartyEmailSent || res.ownerEmailSent
            ? 'Email notification delivered via SMTP.'
            : 'SMTP is not configured; use the WhatsApp share link instead.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not send reminder',
        description: getErrorMessage(error, 'Verify the counterparty email address.'),
      });
    },
  });
}

export function useMarkLoanNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { notificationId?: string; markAll?: boolean }) => {
      const res = await http.patch<{ updatedCount: number }>(
        API_ROUTES.LOANS_NOTIFICATIONS,
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: loansQueryKeys.summary() });
    },
  });
}

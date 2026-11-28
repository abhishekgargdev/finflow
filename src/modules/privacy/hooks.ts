'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type {
  AccountDeletionStatusDTO,
  BackupRestoreResultDTO,
  ConsentRecordDTO,
  RecordConsentInput,
  RestoreBackupPayload,
  ScheduleAccountDeletionInput,
} from './schema';

export const privacyKeys = {
  all: ['privacy'] as const,
  consents: () => ['privacy', 'consents'] as const,
  deletionStatus: () => ['privacy', 'deletion-status'] as const,
};

export function useConsentsQuery() {
  return useQuery({
    queryKey: privacyKeys.consents(),
    queryFn: async () => {
      const res = await http.get<ConsentRecordDTO[]>(API_ROUTES.PRIVACY_CONSENTS);
      return res.data;
    },
  });
}

export function useRecordConsentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RecordConsentInput) => {
      const res = await http.post<ConsentRecordDTO>(API_ROUTES.PRIVACY_CONSENTS, input);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: privacyKeys.consents() });
    },
  });
}

export function useAccountDeletionStatusQuery() {
  return useQuery({
    queryKey: privacyKeys.deletionStatus(),
    queryFn: async () => {
      const res = await http.get<AccountDeletionStatusDTO>(API_ROUTES.PRIVACY_ACCOUNT_DELETION);
      return res.data;
    },
  });
}

export function useScheduleAccountDeletionMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: ScheduleAccountDeletionInput) => {
      const res = await http.post<AccountDeletionStatusDTO & { emailSent: boolean }>(
        API_ROUTES.PRIVACY_ACCOUNT_DELETION,
        input,
      );
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: privacyKeys.deletionStatus() });
      toast({
        variant: 'warning',
        title: 'Account deletion scheduled',
        description: `Your account will be removed in ${data.daysRemaining} days unless cancelled.`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not schedule deletion',
        description: err instanceof HttpClientError ? err.message : 'Please check your input.',
      });
    },
  });
}

export function useCancelAccountDeletionMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (token?: string) => {
      if (token) {
        const res = await http.post<{ cancelled: boolean }>(
          API_ROUTES.PRIVACY_ACCOUNT_DELETION_CANCEL,
          { token },
        );
        return res.data;
      }
      const res = await http.delete<{ cancelled: boolean }>(API_ROUTES.PRIVACY_ACCOUNT_DELETION);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: privacyKeys.deletionStatus() });
      toast({
        variant: 'success',
        title: 'Deletion cancelled',
        description: 'Your FinFlow account and all data remain active.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Cancellation failed',
        description: err instanceof HttpClientError ? err.message : 'Could not cancel deletion.',
      });
    },
  });
}

export function useDownloadPersonalDataZipMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const result = await http.downloadBlob(API_ROUTES.PRIVACY_EXPORT, {
        fallbackFilename: 'finflow-personal-data.zip',
        timeoutMs: 60_000,
      });
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return result.filename;
    },
    onSuccess: (filename) => {
      toast({
        variant: 'success',
        title: 'Personal data exported',
        description: `Downloaded ${filename} (JSON + Excel archive).`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Export failed',
        description: err instanceof HttpClientError ? err.message : 'Could not build data archive.',
      });
    },
  });
}

export function useRestoreBackupMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: RestoreBackupPayload) => {
      const res = await http.post<BackupRestoreResultDTO>(
        API_ROUTES.PRIVACY_BACKUP_RESTORE,
        payload,
      );
      return res.data;
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      toast({
        variant: 'success',
        title: 'Backup restored',
        description: `Restored ${res.accountsRestored} accounts, ${res.expensesRestored} expenses, and ${res.incomesRestored} income entries.`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Restore failed',
        description: err instanceof HttpClientError ? err.message : 'Invalid backup payload.',
      });
    },
  });
}

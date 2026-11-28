'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import type { InboxItemKind } from '@/constants/admin';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type { CronExecutionResult } from './cron-runner';
import type {
  ActiveAnnouncementsResponseDTO,
  AdminAiUsageDTO,
  AdminEmailLogDTO,
  AdminEmailLogsResponseDTO,
  AdminInboxReplyInput,
  AdminInboxResponseDTO,
  AdminInboxStatusInput,
  AdminJobsResponseDTO,
  AdminOverviewDTO,
  AdminSystemHealthDTO,
  AdminUserActionInput,
  AdminUserDetailDTO,
  AdminUsersListResponseDTO,
  AnnouncementDTO,
  CreateAnnouncementInput,
  FeatureFlagsDTO,
  UpdateAnnouncementInput,
  UpdateFeatureFlagsInput,
} from './schema';

export const adminKeys = {
  all: ['admin'] as const,
  overview: () => ['admin', 'overview'] as const,
  users: (params: Record<string, string | number | undefined>) => ['admin', 'users', params] as const,
  userDetail: (id: string) => ['admin', 'users', 'detail', id] as const,
  ai: () => ['admin', 'ai'] as const,
  jobs: () => ['admin', 'jobs'] as const,
  emails: (params: Record<string, string | number | undefined>) => ['admin', 'emails', params] as const,
  inbox: (params: Record<string, string | undefined>) => ['admin', 'inbox', params] as const,
  flags: () => ['admin', 'flags'] as const,
  health: () => ['admin', 'health'] as const,
  announcements: () => ['admin', 'announcements'] as const,
  activeAnnouncements: () => ['announcements', 'active'] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof HttpClientError ? error.message : fallback;
}

export function useAdminOverviewQuery() {
  return useQuery({
    queryKey: adminKeys.overview(),
    queryFn: async () => (await http.get<AdminOverviewDTO>(API_ROUTES.ADMIN_OVERVIEW)).data,
    staleTime: 30_000,
  });
}

export function useAdminUsersQuery(params: {
  search?: string;
  status?: string;
  role?: string;
  page?: number;
  limit?: number;
} = {}) {
  return useQuery({
    queryKey: adminKeys.users(params),
    queryFn: async () =>
      (await http.get<AdminUsersListResponseDTO>(API_ROUTES.ADMIN_USERS, { params })).data,
    staleTime: 15_000,
  });
}

export function useAdminUserDetailQuery(userId: string | null) {
  return useQuery({
    queryKey: adminKeys.userDetail(userId ?? ''),
    queryFn: async () =>
      (await http.get<AdminUserDetailDTO>(`${API_ROUTES.ADMIN_USERS}/${userId}`)).data,
    enabled: Boolean(userId),
  });
}

export function useAdminUserActionMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: { userId: string } & AdminUserActionInput) =>
      (
        await http.patch<{ message: string; user: AdminUserDetailDTO }>(
          `${API_ROUTES.ADMIN_USERS}/${input.userId}`,
          { action: input.action, reason: input.reason },
        )
      ).data,
    onSuccess: (res) => {
      toast({ variant: 'success', title: 'User updated', description: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'User action failed',
        description: getErrorMessage(err, 'Could not complete admin action.'),
      });
    },
  });
}

export function useAdminDeleteUserMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (userId: string) =>
      (await http.delete<{ deleted: true }>(`${API_ROUTES.ADMIN_USERS}/${userId}`)).data,
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Account deleted',
        description: 'User account has been soft-deleted and all sessions revoked.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: getErrorMessage(err, 'Could not delete user account.'),
      });
    },
  });
}

export function useAdminAiUsageQuery() {
  return useQuery({
    queryKey: adminKeys.ai(),
    queryFn: async () => (await http.get<AdminAiUsageDTO>(API_ROUTES.ADMIN_AI)).data,
    staleTime: 20_000,
  });
}

export function useAdminJobsQuery() {
  return useQuery({
    queryKey: adminKeys.jobs(),
    queryFn: async () => (await http.get<AdminJobsResponseDTO>(API_ROUTES.ADMIN_JOBS)).data,
    staleTime: 15_000,
  });
}

export function useTriggerCronJobMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (jobKey: string) =>
      (
        await http.post<CronExecutionResult>(
          `${API_ROUTES.ADMIN_JOBS}/${encodeURIComponent(jobKey)}/trigger`,
          {},
          { timeoutMs: 60_000 },
        )
      ).data,
    onSuccess: (res) => {
      toast({
        variant: res.status === 'success' ? 'success' : 'warning',
        title: res.status === 'success' ? `Job "${res.jobKey}" succeeded` : `Job "${res.jobKey}" failed`,
        description: res.status === 'success' ? `${res.summary} (${res.durationMs}ms)` : res.errorMessage ?? 'Check run logs.',
      });
      void queryClient.invalidateQueries({ queryKey: adminKeys.jobs() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Manual trigger failed',
        description: getErrorMessage(err, 'Could not execute cron job.'),
      });
    },
  });
}

export function useAdminEmailLogsQuery(params: { status?: string; search?: string } = {}) {
  return useQuery({
    queryKey: adminKeys.emails(params),
    queryFn: async () =>
      (await http.get<AdminEmailLogsResponseDTO>(API_ROUTES.ADMIN_EMAILS, { params })).data,
    staleTime: 15_000,
  });
}

export function useRetryEmailMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (logId: string) =>
      (await http.post<AdminEmailLogDTO>(`${API_ROUTES.ADMIN_EMAILS}/${logId}/retry`, {})).data,
    onSuccess: (res) => {
      toast({
        variant: res.status === 'sent' ? 'success' : 'error',
        title: res.status === 'sent' ? 'Email retry delivered' : 'Email retry failed',
        description: res.status === 'sent' ? `Delivered to ${res.to}` : res.errorMessage ?? 'SMTP error',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'emails'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Retry failed',
        description: getErrorMessage(err, 'Could not retry email delivery.'),
      });
    },
  });
}

export function useAdminInboxQuery(params: { kind?: string; status?: string; search?: string } = {}) {
  return useQuery({
    queryKey: adminKeys.inbox(params),
    queryFn: async () =>
      (await http.get<AdminInboxResponseDTO>(API_ROUTES.ADMIN_INBOX, { params })).data,
    staleTime: 15_000,
  });
}

export function useUpdateInboxStatusMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: { kind: InboxItemKind; id: string } & AdminInboxStatusInput) =>
      (
        await http.patch<{ id: string; kind: InboxItemKind; status: string }>(
          `${API_ROUTES.ADMIN_INBOX}/${input.kind}/${input.id}`,
          { status: input.status },
        )
      ).data,
    onSuccess: (res) => {
      toast({ variant: 'success', title: 'Status updated', description: `Marked as ${res.status}.` });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inbox'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Update failed',
        description: getErrorMessage(err, 'Could not update inbox status.'),
      });
    },
  });
}

export function useReplyInboxMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: { kind: InboxItemKind; id: string } & AdminInboxReplyInput) =>
      (
        await http.post<{ id: string; kind: InboxItemKind; sent: boolean; status: string }>(
          `${API_ROUTES.ADMIN_INBOX}/${input.kind}/${input.id}/reply`,
          {
            subject: input.subject,
            message: input.message,
            markResolved: input.markResolved,
          },
        )
      ).data,
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Reply sent',
        description: 'Email reply delivered and inbox status updated.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'emails'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Reply failed',
        description: getErrorMessage(err, 'Could not send email reply. Check SMTP settings.'),
      });
    },
  });
}

export function useAdminFeatureFlagsQuery() {
  return useQuery({
    queryKey: adminKeys.flags(),
    queryFn: async () => (await http.get<FeatureFlagsDTO>(API_ROUTES.ADMIN_FLAGS)).data,
    staleTime: 15_000,
  });
}

export function useUpdateFeatureFlagsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (patch: UpdateFeatureFlagsInput) =>
      (await http.patch<FeatureFlagsDTO>(API_ROUTES.ADMIN_FLAGS, patch)).data,
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: adminKeys.flags() });
      const previous = queryClient.getQueryData<FeatureFlagsDTO>(adminKeys.flags());
      if (previous) {
        queryClient.setQueryData<FeatureFlagsDTO>(adminKeys.flags(), {
          ...previous,
          ...patch,
        });
      }
      return { previous };
    },
    onError: (err, _patch, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(adminKeys.flags(), ctx.previous);
      }
      toast({
        variant: 'error',
        title: 'Flag update failed',
        description: getErrorMessage(err, 'Could not save feature flags.'),
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Feature flags saved' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.flags() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.activeAnnouncements() });
    },
  });
}

export function useAdminSystemHealthQuery() {
  return useQuery({
    queryKey: adminKeys.health(),
    queryFn: async () =>
      (await http.get<AdminSystemHealthDTO>(API_ROUTES.ADMIN_HEALTH, { timeoutMs: 20_000 })).data,
    staleTime: 0,
  });
}

export function useAdminAnnouncementsQuery() {
  return useQuery({
    queryKey: adminKeys.announcements(),
    queryFn: async () => (await http.get<AnnouncementDTO[]>(API_ROUTES.ADMIN_ANNOUNCEMENTS)).data,
    staleTime: 15_000,
  });
}

export function useActiveAnnouncementsQuery() {
  return useQuery({
    queryKey: adminKeys.activeAnnouncements(),
    queryFn: async () =>
      (await http.get<ActiveAnnouncementsResponseDTO>(API_ROUTES.ANNOUNCEMENTS_ACTIVE)).data,
    staleTime: 60_000,
  });
}

export function useCreateAnnouncementMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateAnnouncementInput) =>
      (await http.post<AnnouncementDTO>(API_ROUTES.ADMIN_ANNOUNCEMENTS, input)).data,
    onSuccess: () => {
      toast({ variant: 'success', title: 'Announcement created' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.announcements() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.activeAnnouncements() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Create failed',
        description: getErrorMessage(err, 'Could not create announcement.'),
      });
    },
  });
}

export function useUpdateAnnouncementMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: { id: string } & UpdateAnnouncementInput) => {
      const { id, ...patch } = input;
      return (await http.patch<AnnouncementDTO>(`${API_ROUTES.ADMIN_ANNOUNCEMENTS}/${id}`, patch))
        .data;
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Announcement updated' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.announcements() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.activeAnnouncements() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Update failed',
        description: getErrorMessage(err, 'Could not update announcement.'),
      });
    },
  });
}

export function useDeleteAnnouncementMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) =>
      (await http.delete<{ deleted: true }>(`${API_ROUTES.ADMIN_ANNOUNCEMENTS}/${id}`)).data,
    onSuccess: () => {
      toast({ variant: 'success', title: 'Announcement deleted' });
      void queryClient.invalidateQueries({ queryKey: adminKeys.announcements() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.activeAnnouncements() });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: getErrorMessage(err, 'Could not delete announcement.'),
      });
    },
  });
}

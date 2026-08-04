'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import { AUTH_QUERY_KEYS } from '@/modules/auth/hooks';
import { useCurrency } from '@/providers/currency-provider';
import { useTheme } from '@/providers/theme-provider';
import type {
  ActiveSessionDTO,
  DeleteAccountConfirmInput,
  DeleteAccountRequestInput,
  DeleteAllDataInput,
  EmailChangeConfirmInput,
  EmailChangeRequestInput,
  PushSubscribeInput,
  PushSubscriptionDTO,
  TotpDisableInput,
  TotpSetupDTO,
  TotpVerifyInput,
  UpdateSettingsInput,
  UserSettingsDTO,
} from './schema';

export const SETTINGS_QUERY_KEYS = {
  all: ['settings'] as const,
  detail: () => ['settings', 'detail'] as const,
  sessions: () => ['settings', 'sessions'] as const,
  push: () => ['settings', 'push'] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function mergeSettingsOptimistically(
  current: UserSettingsDTO,
  patch: UpdateSettingsInput,
): UserSettingsDTO {
  return {
    ...current,
    profile: {
      ...current.profile,
      ...(patch.profile?.name !== undefined ? { name: patch.profile.name } : {}),
      ...(patch.profile?.phone !== undefined ? { phone: patch.profile.phone } : {}),
    },
    preferences: {
      ...current.preferences,
      ...(patch.preferences ?? {}),
    },
    appearance: {
      ...current.appearance,
      ...(patch.appearance ?? {}),
    },
    notifications: {
      ...current.notifications,
      channels: {
        ...current.notifications.channels,
        ...(patch.notifications?.channels ?? {}),
      },
      quietHours: {
        ...current.notifications.quietHours,
        ...(patch.notifications?.quietHours ?? {}),
      },
      ...(patch.notifications?.emailDigestMode !== undefined
        ? { emailDigestMode: patch.notifications.emailDigestMode }
        : {}),
    },
    ai: {
      ...current.ai,
      ...(patch.ai ?? {}),
    },
    lists: {
      ...current.lists,
      ...(patch.lists?.paymentMethods !== undefined
        ? { paymentMethods: patch.lists.paymentMethods }
        : {}),
    },
  };
}

/**
 * Fetches the authenticated user's complete FinFlow settings document.
 */
export function useSettingsQuery() {
  return useQuery({
    queryKey: SETTINGS_QUERY_KEYS.detail(),
    queryFn: async () => {
      const res = await http.get<UserSettingsDTO>(API_ROUTES.SETTINGS);
      return res.data;
    },
    staleTime: 60_000,
  });
}

/**
 * Persists settings updates with optimistic UI cache + theme/currency sync and automatic rollback on failure.
 */
export function useUpdateSettingsMutation(options?: { silentSuccess?: boolean }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { setTheme, setAccentColor, setDensity, setReducedMotion } = useTheme();
  const { setCurrency } = useCurrency();

  return useMutation({
    mutationFn: async (input: UpdateSettingsInput) => {
      const res = await http.patch<UserSettingsDTO>(API_ROUTES.SETTINGS, input);
      return res.data;
    },
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: SETTINGS_QUERY_KEYS.detail() });
      const previous = queryClient.getQueryData<UserSettingsDTO>(SETTINGS_QUERY_KEYS.detail());

      if (previous) {
        const next = mergeSettingsOptimistically(previous, patch);
        queryClient.setQueryData(SETTINGS_QUERY_KEYS.detail(), next);
      }

      if (patch.appearance?.theme) setTheme(patch.appearance.theme);
      if (patch.appearance?.accentColor) setAccentColor(patch.appearance.accentColor);
      if (patch.appearance?.density) setDensity(patch.appearance.density);
      if (patch.appearance?.reducedMotion) setReducedMotion(patch.appearance.reducedMotion);
      if (patch.preferences?.currency) setCurrency(patch.preferences.currency);

      return { previous };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(SETTINGS_QUERY_KEYS.detail(), updated);
      setTheme(updated.appearance.theme);
      setAccentColor(updated.appearance.accentColor);
      setDensity(updated.appearance.density);
      setReducedMotion(updated.appearance.reducedMotion);
      setCurrency(updated.preferences.currency);
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.session });

      if (!options?.silentSuccess) {
        toast({ title: 'Settings saved', variant: 'success' });
      }
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(SETTINGS_QUERY_KEYS.detail(), context.previous);
        setTheme(context.previous.appearance.theme);
        setAccentColor(context.previous.appearance.accentColor);
        setDensity(context.previous.appearance.density);
        setReducedMotion(context.previous.appearance.reducedMotion);
        setCurrency(context.previous.preferences.currency);
      }
      toast({
        title: 'Could not save settings',
        description: getErrorMessage(error, 'Changes were reverted. Try again.'),
        variant: 'error',
      });
    },
  });
}

export function useUploadAvatarMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await http.postFormData<{ avatar: string }>(API_ROUTES.SETTINGS_AVATAR, formData);
      return res.data;
    },
    onSuccess: ({ avatar }) => {
      queryClient.setQueryData<UserSettingsDTO | undefined>(SETTINGS_QUERY_KEYS.detail(), (prev) =>
        prev ? { ...prev, profile: { ...prev.profile, avatar } } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.session });
      toast({ title: 'Profile photo updated', variant: 'success' });
    },
    onError: (error) => {
      toast({
        title: 'Avatar upload failed',
        description: getErrorMessage(error, 'Upload a JPEG, PNG, WebP, or AVIF image under 5 MB.'),
        variant: 'error',
      });
    },
  });
}

export function useSetAvatarFromMediaMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (mediaId: string) => {
      const res = await http.post<{ avatar: string; avatarMediaId: string }>(
        API_ROUTES.SETTINGS_AVATAR,
        { mediaId },
      );
      return res.data;
    },
    onSuccess: ({ avatar }) => {
      queryClient.setQueryData<UserSettingsDTO | undefined>(SETTINGS_QUERY_KEYS.detail(), (prev) =>
        prev ? { ...prev, profile: { ...prev.profile, avatar } } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.session });
      void queryClient.invalidateQueries({ queryKey: ['media'] });
      toast({ title: 'Profile photo updated', variant: 'success' });
    },
    onError: (error) => {
      toast({
        title: 'Could not save profile photo',
        description: getErrorMessage(error, 'Please try uploading your avatar again.'),
        variant: 'error',
      });
    },
  });
}

export function useRemoveAvatarMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await http.delete<{ avatar: null }>(API_ROUTES.SETTINGS_AVATAR);
      return res.data;
    },
    onSuccess: () => {
      queryClient.setQueryData<UserSettingsDTO | undefined>(SETTINGS_QUERY_KEYS.detail(), (prev) =>
        prev ? { ...prev, profile: { ...prev.profile, avatar: null } } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.session });
      toast({ title: 'Profile photo removed', variant: 'info' });
    },
    onError: (error) => {
      toast({
        title: 'Could not remove avatar',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

export function useRequestEmailChangeMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: EmailChangeRequestInput) => {
      const res = await http.post<{ pendingEmail: string; emailSent: boolean; expiresAt: string }>(
        API_ROUTES.SETTINGS_EMAIL_CHANGE,
        input,
      );
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.detail() });
      toast({
        title: data.emailSent ? 'Verification code sent' : 'Email change requested',
        description: data.emailSent
          ? `Check ${data.pendingEmail} for your 8-character verification code.`
          : 'SMTP is not configured on this environment. Configure SMTP to receive verification codes.',
        variant: data.emailSent ? 'success' : 'warning',
      });
    },
    onError: (error) => {
      toast({
        title: 'Email change failed',
        description: getErrorMessage(error, 'Verify your password and new email address.'),
        variant: 'error',
      });
    },
  });
}

export function useConfirmEmailChangeMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: EmailChangeConfirmInput) => {
      const res = await http.post<{ email: string }>(API_ROUTES.SETTINGS_EMAIL_CHANGE_CONFIRM, input);
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.detail() });
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.session });
      toast({
        title: 'Email updated & verified',
        description: `Your account email is now ${data.email}.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Verification failed',
        description: getErrorMessage(error, 'Check the verification code and try again.'),
        variant: 'error',
      });
    },
  });
}

export function useActiveSessionsQuery(enabled = true) {
  return useQuery({
    queryKey: SETTINGS_QUERY_KEYS.sessions(),
    queryFn: async () => {
      const res = await http.get<{ sessions: ActiveSessionDTO[] }>(API_ROUTES.SETTINGS_SESSIONS);
      return res.data.sessions;
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useRevokeSessionMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await http.delete<{ revoked: boolean }>(
        `${API_ROUTES.SETTINGS_SESSIONS}/${encodeURIComponent(sessionId)}`,
      );
      return res.data;
    },
    onMutate: async (sessionId) => {
      await queryClient.cancelQueries({ queryKey: SETTINGS_QUERY_KEYS.sessions() });
      const previous = queryClient.getQueryData<ActiveSessionDTO[]>(SETTINGS_QUERY_KEYS.sessions());
      if (previous) {
        queryClient.setQueryData(
          SETTINGS_QUERY_KEYS.sessions(),
          previous.filter((s) => s.id !== sessionId),
        );
      }
      return { previous };
    },
    onSuccess: () => {
      toast({ title: 'Session revoked', variant: 'success' });
    },
    onError: (error, _id, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(SETTINGS_QUERY_KEYS.sessions(), ctx.previous);
      }
      toast({
        title: 'Could not revoke session',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

export function useRevokeOtherSessionsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await http.delete<{ revokedCount: number }>(API_ROUTES.SETTINGS_SESSIONS);
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.sessions() });
      toast({
        title: 'Other sessions signed out',
        description:
          data.revokedCount > 0
            ? `Revoked ${data.revokedCount} active session${data.revokedCount === 1 ? '' : 's'}.`
            : 'No other active sessions were found.',
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Revocation failed',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

export function useSetupTotpMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const res = await http.post<TotpSetupDTO>(API_ROUTES.SETTINGS_2FA_SETUP);
      return res.data;
    },
    onError: (error) => {
      toast({
        title: 'Could not start 2FA setup',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

export function useVerifyTotpMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: TotpVerifyInput) => {
      const res = await http.post<{
        twoFactorEnabled: boolean;
        enabledAt: string;
        backupCodes: string[];
      }>(API_ROUTES.SETTINGS_2FA_VERIFY, input);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.detail() });
      toast({
        title: 'Two-factor authentication enabled',
        description: 'Save your backup recovery codes in a secure password manager.',
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Verification failed',
        description: getErrorMessage(error, 'Enter the latest 6-digit code from your app.'),
        variant: 'error',
      });
    },
  });
}

export function useDisableTotpMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: TotpDisableInput) => {
      const res = await http.post<{ twoFactorEnabled: boolean }>(
        API_ROUTES.SETTINGS_2FA_DISABLE,
        input,
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.detail() });
      toast({ title: 'Two-factor authentication disabled', variant: 'info' });
    },
    onError: (error) => {
      toast({
        title: 'Could not disable 2FA',
        description: getErrorMessage(error, 'Check your password and authenticator code.'),
        variant: 'error',
      });
    },
  });
}

export function usePushSubscriptionsQuery(enabled = true) {
  return useQuery({
    queryKey: SETTINGS_QUERY_KEYS.push(),
    queryFn: async () => {
      const res = await http.get<{ subscriptions: PushSubscriptionDTO[] }>(
        API_ROUTES.PUSH_SUBSCRIBE,
      );
      return res.data.subscriptions;
    },
    enabled,
    staleTime: 60_000,
  });
}

export function useSubscribePushMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: PushSubscribeInput) => {
      const res = await http.post<{ subscription: PushSubscriptionDTO }>(
        API_ROUTES.PUSH_SUBSCRIBE,
        input,
      );
      return res.data.subscription;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.push() });
      toast({ title: 'Push notifications enabled on this device', variant: 'success' });
    },
    onError: (error) => {
      toast({
        title: 'Could not register push device',
        description: getErrorMessage(error, 'Check browser notification permissions.'),
        variant: 'error',
      });
    },
  });
}

export function useUnsubscribePushMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (endpoint: string) => {
      const res = await http.deleteWithBody<{ removed: boolean }>(API_ROUTES.PUSH_SUBSCRIBE, {
        endpoint,
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.push() });
      toast({ title: 'Push device disconnected', variant: 'info' });
    },
    onError: (error) => {
      toast({
        title: 'Could not remove device',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

export function useSendTestPushMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const res = await http.post<{ sent: number; pruned: number }>(API_ROUTES.SETTINGS_PUSH_TEST);
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.push() });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({
        title: 'Test notification dispatched',
        description:
          data.sent > 0
            ? `Added to your inbox and pushed to ${data.sent} active device${data.sent === 1 ? '' : 's'}.`
            : 'Added to your in-app notification bell. Enable Web Push on this device to also test browser push.',
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Test notification failed',
        description: getErrorMessage(error, 'Could not dispatch test notification.'),
        variant: 'error',
      });
    },
  });
}

export function useClearAiHistoryMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const res = await http.post<{ deletedConversations: number; deletedMessages: number }>(
        API_ROUTES.SETTINGS_AI_CLEAR_HISTORY,
      );
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['advisor'] });
      toast({
        title: 'AI conversation history cleared',
        description: `Removed ${data.deletedConversations} conversation${data.deletedConversations === 1 ? '' : 's'}.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Could not clear AI history',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

export function useDeleteAllDataMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: DeleteAllDataInput) => {
      const res = await http.post<{ deletedRecords: number }>(
        API_ROUTES.SETTINGS_DATA_DELETE_ALL,
        input,
      );
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.clear();
      toast({
        title: 'Workspace financial data cleared',
        description: `Soft-deleted ${data.deletedRecords} record${data.deletedRecords === 1 ? '' : 's'}.`,
        variant: 'info',
      });
    },
    onError: (error) => {
      toast({
        title: 'Could not delete data',
        description: getErrorMessage(error, 'Check confirmation phrase and password.'),
        variant: 'error',
      });
    },
  });
}

export function useRequestAccountDeletionMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: DeleteAccountRequestInput) => {
      const res = await http.post<{ emailSent: boolean; expiresAt: string }>(
        API_ROUTES.SETTINGS_ACCOUNT_DELETE,
        input,
      );
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEYS.detail() });
      toast({
        title: data.emailSent ? 'Confirmation code emailed' : 'Deletion code generated',
        description: data.emailSent
          ? 'Check your email for the single-use deletion confirmation code.'
          : 'SMTP is not configured on this environment. Configure SMTP to email confirmation codes.',
        variant: data.emailSent ? 'warning' : 'info',
      });
    },
    onError: (error) => {
      toast({
        title: 'Could not start account deletion',
        description: getErrorMessage(error, 'Check your email and current password.'),
        variant: 'error',
      });
    },
  });
}

export function useConfirmAccountDeletionMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: DeleteAccountConfirmInput) => {
      const res = await http.post<{ deleted: boolean }>(
        API_ROUTES.SETTINGS_ACCOUNT_DELETE_CONFIRM,
        input,
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.clear();
      toast({ title: 'Account deleted', variant: 'info' });
    },
    onError: (error) => {
      toast({
        title: 'Account deletion failed',
        description: getErrorMessage(error, 'Verify your confirmation code and password.'),
        variant: 'error',
      });
    },
  });
}

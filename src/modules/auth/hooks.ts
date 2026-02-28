'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clearServiceWorkerApiCache } from '@/components/pwa/service-worker-registrar';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import { clearOfflineQuickRefs } from '@/lib/offline-queue';
import type {
  AuthUserProfile,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginHistoryEntry,
  LoginInput,
  ResendVerificationInput,
  ResetPasswordInput,
  SignupInput,
  VerifyEmailInput,
} from '@/modules/auth/schema';
import type { PaginationMeta } from '@/types/api';

export const AUTH_QUERY_KEYS = {
  session: ['auth', 'session'] as const,
  history: (page: number, limit: number) => ['auth', 'history', page, limit] as const,
  resetToken: (token: string) => ['auth', 'reset-token', token] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function useCurrentUserQuery(enabled = true) {
  return useQuery({
    queryKey: AUTH_QUERY_KEYS.session,
    enabled,
    queryFn: async () => {
      const res = await http.get<{ user: AuthUserProfile }>(API_ROUTES.AUTH_SESSION);
      return res.data.user;
    },
    retry: false,
  });
}

export function useLoginHistoryQuery(page = 1, limit = 10) {
  return useQuery({
    queryKey: AUTH_QUERY_KEYS.history(page, limit),
    queryFn: async () => {
      const res = await http.get<LoginHistoryEntry[]>(API_ROUTES.AUTH_HISTORY, {
        params: { page, limit },
      });
      return {
        items: res.data,
        pagination: res.meta.pagination as PaginationMeta | undefined,
      };
    },
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: LoginInput) => {
      const res = await http.post<{ user: AuthUserProfile }>(API_ROUTES.AUTH_LOGIN, input);
      return res.data.user;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEYS.session, user);
      toast({
        variant: 'success',
        title: `Welcome back, ${user.name}`,
        description: 'Your session is active.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Sign in failed',
        description: getErrorMessage(error, 'Please verify your credentials and try again.'),
      });
    },
  });
}

export function useSignupMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: SignupInput) => {
      const res = await http.post<{ user: AuthUserProfile }>(API_ROUTES.AUTH_SIGNUP, input);
      return res.data.user;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEYS.session, user);
      toast({
        variant: 'success',
        title: 'Workspace created',
        description: 'We seeded your default categories and Cash account. Check your inbox to verify your email.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Registration failed',
        description: getErrorMessage(error, 'Could not create your account.'),
      });
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      await http.post<{ loggedOut: boolean }>(API_ROUTES.AUTH_LOGOUT);
    },
    onSuccess: () => {
      queryClient.clear();
      clearServiceWorkerApiCache();
      clearOfflineQuickRefs();
      toast({
        variant: 'info',
        title: 'Signed out',
        description: 'Your session and local caches have been cleared securely.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Sign out failed',
        description: getErrorMessage(error, 'Could not close session.'),
      });
    },
  });
}

export function useForgotPasswordMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: ForgotPasswordInput) => {
      const res = await http.post<{ sent: boolean }>(API_ROUTES.AUTH_FORGOT_PASSWORD, input);
      return res.data;
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Reset instructions sent',
        description: 'If an account matches that email, a 30-minute reset link is on its way.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Request failed',
        description: getErrorMessage(error, 'Please try again shortly.'),
      });
    },
  });
}

export function useResetPasswordMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: ResetPasswordInput) => {
      const res = await http.post<{ reset: boolean }>(API_ROUTES.AUTH_RESET_PASSWORD, input);
      return res.data;
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Password updated',
        description: 'All prior sessions were revoked. Sign in with your new password.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Password reset failed',
        description: getErrorMessage(error, 'The reset link may be invalid or expired.'),
      });
    },
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: ChangePasswordInput) => {
      const res = await http.post<{ user: AuthUserProfile }>(
        API_ROUTES.AUTH_CHANGE_PASSWORD,
        input,
      );
      return res.data.user;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEYS.session, user);
      toast({
        variant: 'success',
        title: 'Password changed',
        description: 'Other active sessions have been signed out automatically.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Password update failed',
        description: getErrorMessage(error, 'Could not update your password.'),
      });
    },
  });
}

export function useVerifyEmailMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: VerifyEmailInput) => {
      const res = await http.post<{ verified: boolean }>(API_ROUTES.AUTH_VERIFY_EMAIL, input);
      return res.data;
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Email verified',
        description: 'Your FinFlow account is now verified.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Verification failed',
        description: getErrorMessage(error, 'This verification link may have expired.'),
      });
    },
  });
}

export function useResendVerificationMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: ResendVerificationInput) => {
      const res = await http.post<{ sent: boolean }>(API_ROUTES.AUTH_RESEND_VERIFICATION, input);
      return res.data;
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Verification email sent',
        description: 'If your account is unverified, a fresh 24-hour link was sent.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not resend email',
        description: getErrorMessage(error, 'Please wait a moment before trying again.'),
      });
    },
  });
}

export function useRefreshSessionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const res = await http.post<{ user: AuthUserProfile }>(API_ROUTES.AUTH_REFRESH);
      return res.data.user;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEYS.session, user);
    },
  });
}

export function useValidateResetTokenQuery(token: string) {
  return useQuery({
    queryKey: AUTH_QUERY_KEYS.resetToken(token),
    enabled: token.trim().length > 0,
    queryFn: async () => {
      const res = await http.get<{ valid: boolean; reason?: 'missing' | 'invalid' | 'expired' }>(
        API_ROUTES.AUTH_RESET_PASSWORD,
        {
          params: { token },
          retries: 0,
          skipAuthRedirect: true,
        },
      );
      return res.data;
    },
    retry: false,
    staleTime: 30_000,
  });
}

export function useTwoFactorChallengeMutation() {
  return useMutation({
    mutationFn: async (input: { code: string; mode: 'totp' | 'backup'; trustDevice: boolean }) => {
      const res = await http.post<{
        verified: boolean;
        method: 'totp' | 'backup';
        backupCodesRemaining: number;
      }>(API_ROUTES.AUTH_2FA_VERIFY, input, { skipAuthRedirect: true });
      return res.data;
    },
  });
}

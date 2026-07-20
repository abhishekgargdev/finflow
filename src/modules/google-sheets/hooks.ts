'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import {
  GOOGLE_SHEETS_CONFIG,
  type GoogleSheetsSyncModule,
} from '@/constants/google-sheets';
import { API_ROUTES } from '@/constants/routes';
import { HttpClientError, http } from '@/lib/http';
import type {
  GoogleConnectResultDTO,
  GoogleConnectionStatusDTO,
  GoogleSyncResultDTO,
  UpdateGoogleSettingsInput,
} from './schema';
import {
  clearCachedWorkspaceAccessToken,
  getCachedWorkspaceAccessToken,
  signInWorkspaceGoogle,
  signOutWorkspaceGoogle,
} from './workspace-auth';

export const googleSheetsKeys = {
  all: ['google-sheets'] as const,
  status: () => [...googleSheetsKeys.all, 'status'] as const,
};

export function useGoogleSheetsStatusQuery() {
  return useQuery({
    queryKey: googleSheetsKeys.status(),
    queryFn: async () => {
      const res = await http.get<GoogleConnectionStatusDTO>(API_ROUTES.GOOGLE_STATUS);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useUpdateGooglePreferencesMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateGoogleSettingsInput) => {
      const res = await http.patch<GoogleConnectionStatusDTO>(API_ROUTES.GOOGLE_STATUS, input);
      return res.data;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: googleSheetsKeys.status() });
      const previous = queryClient.getQueryData<GoogleConnectionStatusDTO>(
        googleSheetsKeys.status(),
      );

      if (previous) {
        queryClient.setQueryData<GoogleConnectionStatusDTO>(googleSheetsKeys.status(), {
          ...previous,
          selectedModules: input.selectedModules ?? previous.selectedModules,
          autoDailySync: input.autoDailySync ?? previous.autoDailySync,
        });
      }

      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(googleSheetsKeys.status(), context.previous);
      }
      toast({
        title: 'Could not update sync settings',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(googleSheetsKeys.status(), updated);
    },
  });
}

export function useConnectGoogleSheetsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (mode: 'workspace_popup' | 'oauth_offline') => {
      if (mode === 'oauth_offline') {
        const res = await http.get<GoogleConnectResultDTO>(API_ROUTES.GOOGLE_CONNECT);
        window.location.assign(res.data.authorizeUrl);
        return null;
      }

      const { email } = await signInWorkspaceGoogle();
      const res = await http.post<GoogleConnectionStatusDTO>(API_ROUTES.GOOGLE_CONNECT, {
        email,
      });
      return res.data;
    },
    onSuccess: (data) => {
      if (!data) return;
      queryClient.setQueryData(googleSheetsKeys.status(), data);
      toast({
        title: 'Google Sheets connected',
        description: data.email
          ? `Connected as ${data.email}. You can now sync your FinFlow Data spreadsheet.`
          : 'Your Google account is connected for Sheets sync.',
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Google connection failed',
        description: error instanceof Error ? error.message : 'Could not authorize Google Sheets.',
        variant: 'error',
      });
    },
  });
}

export function useSyncGoogleSheetsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (params: {
      modules?: GoogleSheetsSyncModule[];
      hasOfflineRefreshToken: boolean;
      workspacePopupAvailable: boolean;
    }) => {
      let accessToken = getCachedWorkspaceAccessToken();

      if (!params.hasOfflineRefreshToken && !accessToken && params.workspacePopupAvailable) {
        const signInResult = await signInWorkspaceGoogle();
        accessToken = signInResult.accessToken;
        await http.post<GoogleConnectionStatusDTO>(API_ROUTES.GOOGLE_CONNECT, {
          email: signInResult.email,
        });
      }

      const headers: Record<string, string> = {};
      if (accessToken) {
        headers[GOOGLE_SHEETS_CONFIG.GOOGLE_ACCESS_TOKEN_HEADER] = accessToken;
      }

      const res = await http.post<GoogleSyncResultDTO>(
        API_ROUTES.GOOGLE_SYNC,
        params.modules ? { modules: params.modules } : {},
        { headers, timeoutMs: 120_000 },
      );
      return res.data;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: googleSheetsKeys.status() });
      toast({
        title: result.createdNewSpreadsheet
          ? 'Created "FinFlow Data" spreadsheet'
          : 'Google Sheet synced',
        description: `Synced ${result.rowsWritten.toLocaleString()} rows across ${result.tabsSynced.length} tabs.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      if (error instanceof HttpClientError && error.status === 401) {
        clearCachedWorkspaceAccessToken();
      }
      void queryClient.invalidateQueries({ queryKey: googleSheetsKeys.status() });
      toast({
        title: 'Google Sheets sync failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      });
    },
  });
}

export function useDisconnectGoogleSheetsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      await signOutWorkspaceGoogle();
      const res = await http.post<GoogleConnectionStatusDTO>(API_ROUTES.GOOGLE_DISCONNECT);
      return res.data;
    },
    onSuccess: (status) => {
      queryClient.setQueryData(googleSheetsKeys.status(), status);
      toast({
        title: 'Google Sheets disconnected',
        description:
          'FinFlow access has been removed. Your existing "FinFlow Data" sheet remains safely in your Google Drive.',
        variant: 'info',
      });
    },
    onError: (error) => {
      toast({
        title: 'Could not disconnect',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      });
    },
  });
}

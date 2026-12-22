'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type { DemoActionResultDTO, OnboardingStateDTO, UpdateOnboardingInput } from './schema';

export const ONBOARDING_QUERY_KEYS = {
  root: ['onboarding'] as const,
  state: () => ['onboarding', 'state'] as const,
};

function invalidateWorkspaceQueries(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ONBOARDING_QUERY_KEYS.root });
  void queryClient.invalidateQueries({ queryKey: ['auth'] });
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  void queryClient.invalidateQueries({ queryKey: ['accounts'] });
  void queryClient.invalidateQueries({ queryKey: ['categories'] });
  void queryClient.invalidateQueries({ queryKey: ['income'] });
  void queryClient.invalidateQueries({ queryKey: ['expenses'] });
  void queryClient.invalidateQueries({ queryKey: ['budgets'] });
  void queryClient.invalidateQueries({ queryKey: ['goals'] });
  void queryClient.invalidateQueries({ queryKey: ['loans'] });
  void queryClient.invalidateQueries({ queryKey: ['investments'] });
  void queryClient.invalidateQueries({ queryKey: ['settings'] });
}

export function useOnboardingQuery(enabled = true) {
  return useQuery({
    queryKey: ONBOARDING_QUERY_KEYS.state(),
    queryFn: async () => {
      const res = await http.get<OnboardingStateDTO>(API_ROUTES.ONBOARDING);
      return res.data;
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useUpdateOnboardingMutation(options?: { silent?: boolean }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: UpdateOnboardingInput) => {
      const res = await http.patch<OnboardingStateDTO>(API_ROUTES.ONBOARDING, payload);
      return res.data;
    },
    onSuccess: (nextState) => {
      queryClient.setQueryData(ONBOARDING_QUERY_KEYS.state(), nextState);
      invalidateWorkspaceQueries(queryClient);
    },
    onError: (error) => {
      if (options?.silent) return;
      toast({
        variant: 'error',
        title: 'Could not save setup step',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    },
  });
}

export function useLoadDemoDataMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await http.post<DemoActionResultDTO>(API_ROUTES.ONBOARDING_DEMO, {});
      return res.data;
    },
    onSuccess: (res) => {
      invalidateWorkspaceQueries(queryClient);
      toast({
        variant: 'success',
        title: res.alreadyLoaded ? 'Demo Mode already active' : 'Demo Mode loaded',
        description: res.message,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Failed to load demo data',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    },
  });
}

export function useClearDemoDataMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await http.delete<DemoActionResultDTO>(API_ROUTES.ONBOARDING_DEMO);
      return res.data;
    },
    onSuccess: (res) => {
      invalidateWorkspaceQueries(queryClient);
      toast({
        variant: 'success',
        title: 'Demo data cleared',
        description: res.message,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Failed to remove demo data',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    },
  });
}

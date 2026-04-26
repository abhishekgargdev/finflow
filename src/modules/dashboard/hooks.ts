'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import type { DashboardRange } from '@/constants/dashboard';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type {
  DashboardAdvisorAnswerDTO,
  DashboardAdvisorQuestionInput,
  DashboardOverviewResponse,
  DashboardPreferencesDTO,
  UpdateDashboardPreferencesInput,
} from '@/modules/dashboard/schema';

export interface DashboardFilterParams {
  range: DashboardRange;
  from?: string;
  to?: string;
}

export const dashboardQueryKeys = {
  all: ['dashboard'] as const,
  overview: (params: DashboardFilterParams) =>
    ['dashboard', 'overview', params.range, params.from ?? '', params.to ?? ''] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function useDashboardOverviewQuery(params: DashboardFilterParams) {
  const ready =
    params.range !== 'custom' || (Boolean(params.from) && Boolean(params.to));

  return useQuery({
    queryKey: dashboardQueryKeys.overview(params),
    enabled: ready,
    staleTime: 45_000,
    queryFn: async () => {
      const res = await http.get<DashboardOverviewResponse>(API_ROUTES.DASHBOARD, {
        params: {
          range: params.range,
          from: params.range === 'custom' ? params.from : undefined,
          to: params.range === 'custom' ? params.to : undefined,
        },
      });
      return res.data;
    },
  });
}

export function useUpdateDashboardPreferencesMutation(activeParams: DashboardFilterParams) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateDashboardPreferencesInput) => {
      const res = await http.patch<DashboardPreferencesDTO>(
        API_ROUTES.DASHBOARD_PREFERENCES,
        input,
      );
      return res.data;
    },
    onMutate: async (nextPrefs) => {
      const key = dashboardQueryKeys.overview(activeParams);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DashboardOverviewResponse>(key);

      if (previous) {
        queryClient.setQueryData<DashboardOverviewResponse>(key, {
          ...previous,
          preferences: {
            order: [...nextPrefs.order],
            hidden: [...nextPrefs.hidden],
          },
        });
      }

      return { previous, key };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.key, context.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not save dashboard layout',
        description: getErrorMessage(error, 'Layout changes were reverted.'),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
    },
  });
}

export function useDashboardAdvisorMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: DashboardAdvisorQuestionInput) => {
      const res = await http.post<DashboardAdvisorAnswerDTO>(
        API_ROUTES.DASHBOARD_ADVISOR,
        input,
        { timeoutMs: 25_000 },
      );
      return res.data;
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'AI Advisor unavailable',
        description: getErrorMessage(error, 'Please try again in a moment.'),
      });
    },
  });
}

/**
 * Lightweight mobile pull-to-refresh gesture hook bound to the top of the viewport.
 */
export function usePullToRefresh(onRefresh: () => Promise<unknown>, enabled = true) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);
  const threshold = 72;

  const triggerRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
      setPullDistance(0);
    }
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const handleTouchStart = (event: TouchEvent) => {
      if (window.scrollY > 4 || refreshing) return;
      startYRef.current = event.touches[0]?.clientY ?? null;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (startYRef.current === null || refreshing) return;
      const currentY = event.touches[0]?.clientY ?? startYRef.current;
      const delta = currentY - startYRef.current;
      if (delta > 0 && window.scrollY <= 4) {
        setPullDistance(Math.min(110, Math.round(delta * 0.55)));
      } else {
        setPullDistance(0);
      }
    };

    const handleTouchEnd = () => {
      if (startYRef.current === null) return;
      startYRef.current = null;
      if (pullDistance >= threshold && !refreshing) {
        void triggerRefresh();
      } else {
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [enabled, pullDistance, refreshing, triggerRefresh]);

  return { pullDistance, refreshing, readyToRelease: pullDistance >= threshold };
}

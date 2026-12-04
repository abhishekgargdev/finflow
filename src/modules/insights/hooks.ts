'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  AddDashboardWidgetInput,
  ChartDefinitionDTO,
  ChartDefinitionInput,
  ChartQueryResultDTO,
  ChartShareLinkDTO,
  ChartVersionDTO,
  CreateDashboardInput,
  CreateInsightReportInput,
  DashboardLayoutDTO,
  DrillDownResultDTO,
  ExecuteQueryInput,
  InsightReportDTO,
  PatchDashboardLayoutInput,
  UpdateChartInput,
  UpdateDashboardInput,
} from './schema';
import type {
  ChartTypeMeta,
  DataSourceConfig,
  INSIGHTS_LIMITS,
  InsightTemplateConfig,
} from '@/constants/insights';

export interface InsightsMetadataDTO {
  sources: DataSourceConfig[];
  chartTypes: ChartTypeMeta[];
  templates: InsightTemplateConfig[];
  limits: typeof INSIGHTS_LIMITS;
}

export const INSIGHTS_QUERY_KEYS = {
  all: ['insights'] as const,
  metadata: () => ['insights', 'metadata'] as const,
  charts: (params?: Record<string, string | boolean | number | undefined>) =>
    ['insights', 'charts', params ?? {}] as const,
  chart: (id: string) => ['insights', 'chart', id] as const,
  versions: (id: string) => ['insights', 'versions', id] as const,
  query: (key: string) => ['insights', 'query', key] as const,
  reports: () => ['insights', 'reports'] as const,
  dashboards: () => ['dashboards'] as const,
  dashboard: (id: string) => ['dashboards', id] as const,
};

export function useInsightsMetadataQuery() {
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.metadata(),
    queryFn: async () => {
      const res = await http.get<InsightsMetadataDTO>(API_ROUTES.INSIGHTS_METADATA);
      return res.data;
    },
    staleTime: 10 * 60_000,
  });
}

export function useChartsListQuery(params?: {
  search?: string;
  source?: string;
  chartType?: string;
  tag?: string;
  favoritesOnly?: boolean;
  pinnedOnly?: boolean;
  sortBy?: 'updatedAt' | 'createdAt' | 'name';
  sortOrder?: 'asc' | 'desc';
}) {
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.charts(params),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params?.search) sp.set('search', params.search);
      if (params?.source) sp.set('source', params.source);
      if (params?.chartType) sp.set('chartType', params.chartType);
      if (params?.tag) sp.set('tag', params.tag);
      if (params?.favoritesOnly) sp.set('favoritesOnly', 'true');
      if (params?.pinnedOnly) sp.set('pinnedOnly', 'true');
      if (params?.sortBy) sp.set('sortBy', params.sortBy);
      if (params?.sortOrder) sp.set('sortOrder', params.sortOrder);
      const qs = sp.toString();
      const res = await http.get<ChartDefinitionDTO[]>(
        `${API_ROUTES.INSIGHTS_CHARTS}${qs ? `?${qs}` : ''}`,
      );
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useChartDetailQuery(chartId: string | null) {
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.chart(chartId ?? ''),
    enabled: Boolean(chartId),
    queryFn: async () => {
      const res = await http.get<ChartDefinitionDTO>(`${API_ROUTES.INSIGHTS_CHARTS}/${chartId}`);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useChartVersionsQuery(chartId: string | null, enabled = true) {
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.versions(chartId ?? ''),
    enabled: Boolean(chartId) && enabled,
    queryFn: async () => {
      const res = await http.get<ChartVersionDTO[]>(
        `${API_ROUTES.INSIGHTS_CHARTS}/${chartId}/versions`,
      );
      return res.data;
    },
  });
}

export function useExecuteChartQuery(
  input: ExecuteQueryInput | null,
  options?: { enabled?: boolean; refetchIntervalMs?: number },
) {
  const serialized = input ? JSON.stringify(input) : '';
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.query(serialized),
    enabled: Boolean(input) && (options?.enabled ?? true),
    queryFn: async () => {
      const res = await http.post<ChartQueryResultDTO>(API_ROUTES.INSIGHTS_QUERY, input);
      return res.data;
    },
    staleTime: 30_000,
    refetchInterval:
      options?.refetchIntervalMs && options.refetchIntervalMs >= 10_000
        ? options.refetchIntervalMs
        : false,
    refetchOnWindowFocus: false,
  });
}

export function useDrillDownMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (input: ExecuteQueryInput) => {
      const res = await http.post<DrillDownResultDTO>(API_ROUTES.INSIGHTS_QUERY, input);
      return res.data;
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not load underlying records',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useCreateChartMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: ChartDefinitionInput) => {
      const res = await http.post<ChartDefinitionDTO>(API_ROUTES.INSIGHTS_CHARTS, payload);
      return res.data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      toast({
        variant: 'success',
        title: 'Chart saved',
        description: `"${created.name}" is now available in your Insights Library.`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save chart',
        description: err instanceof Error ? err.message : 'Check your chart configuration.',
      });
    },
  });
}

export function useUpdateChartMutation(chartId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (patch: UpdateChartInput) => {
      const res = await http.patch<ChartDefinitionDTO>(
        `${API_ROUTES.INSIGHTS_CHARTS}/${chartId}`,
        patch,
      );
      return res.data;
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      toast({
        variant: 'success',
        title: 'Chart updated',
        description: `Saved v${updated.version} of "${updated.name}".`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update chart',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useToggleFavoriteChartMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, isFavorite }: { id: string; isFavorite: boolean }) => {
      const res = await http.patch<ChartDefinitionDTO>(`${API_ROUTES.INSIGHTS_CHARTS}/${id}`, {
        isFavorite,
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update favorite',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useDuplicateChartMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (chartId: string) => {
      const res = await http.post<ChartDefinitionDTO>(
        `${API_ROUTES.INSIGHTS_CHARTS}/${chartId}/duplicate`,
        {},
      );
      return res.data;
    },
    onSuccess: (copy) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'Chart duplicated',
        description: `Created "${copy.name}".`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not duplicate chart',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useDeleteChartMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (chartId: string) => {
      const res = await http.delete<{ deleted: true; id: string }>(
        `${API_ROUTES.INSIGHTS_CHARTS}/${chartId}`,
      );
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      toast({
        variant: 'info',
        title: 'Chart moved to Trash',
        description: 'You can restore this chart immediately or from Trash within 30 days.',
        actionLabel: 'Undo',
        onAction: () => {
          void http
            .post(`${API_ROUTES.INSIGHTS_CHARTS}/${data.id}/restore`, {})
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
              toast({ variant: 'success', title: 'Chart restored' });
            });
        },
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not delete chart',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useRestoreChartVersionMutation(chartId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (version: number) => {
      const res = await http.post<ChartDefinitionDTO>(
        `${API_ROUTES.INSIGHTS_CHARTS}/${chartId}/restore`,
        { version },
      );
      return res.data;
    },
    onSuccess: (restored) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'Version restored',
        description: `Restored "${restored.name}" as v${restored.version}.`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not restore version',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useAiGenerateChartMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (prompt: string) => {
      const res = await http.post<{
        definition: ChartDefinitionInput;
        provider: string;
        model: string;
      }>(API_ROUTES.INSIGHTS_AI_GENERATE, { prompt }, { timeoutMs: 30_000 });
      return res.data;
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'AI drafted your chart',
        description: 'Review the configuration and live data before saving.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'AI chart assist failed',
        description: err instanceof Error ? err.message : 'Try rephrasing your description.',
      });
    },
  });
}

export function useAiExplainChartMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: {
      chartName: string;
      source: string;
      chartType: string;
      currency: string;
      periodLabel: string;
      summary: Record<string, number>;
      rows: Array<Record<string, string | number | null>>;
    }) => {
      const res = await http.post<{
        explanation: string;
        disclaimer?: string;
        provider: string;
      }>(API_ROUTES.INSIGHTS_AI_EXPLAIN, payload, { timeoutMs: 30_000 });
      return res.data;
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not explain chart',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useCreateChartShareMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ chartId, expiresInDays }: { chartId: string; expiresInDays: number }) => {
      const res = await http.post<ChartShareLinkDTO>(
        `${API_ROUTES.INSIGHTS_CHARTS}/${chartId}/share`,
        { expiresInDays },
      );
      return res.data;
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Expiring share link created' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not create share link',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Multi-Chart Reports Hooks
// ---------------------------------------------------------------------------

export function useInsightReportsQuery() {
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.reports(),
    queryFn: async () => {
      const res = await http.get<InsightReportDTO[]>(API_ROUTES.INSIGHTS_REPORTS);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useCreateInsightReportMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: CreateInsightReportInput) => {
      const res = await http.post<InsightReportDTO>(API_ROUTES.INSIGHTS_REPORTS, payload);
      return res.data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.reports() });
      toast({
        variant: 'success',
        title: 'Multi-chart report saved',
        description: `"${created.name}" is ready to view or export.`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save report',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useDeleteInsightReportMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.delete<{ deleted: true }>(`${API_ROUTES.INSIGHTS_REPORTS}/${id}`);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.reports() });
      toast({ variant: 'info', title: 'Composed report deleted' });
    },
  });
}

// ---------------------------------------------------------------------------
// Multi-Dashboard Layouts & Pinning Hooks (with optimistic updates & rollback)
// ---------------------------------------------------------------------------

export function useDashboardsQuery() {
  return useQuery({
    queryKey: INSIGHTS_QUERY_KEYS.dashboards(),
    queryFn: async () => {
      const res = await http.get<DashboardLayoutDTO[]>(API_ROUTES.DASHBOARDS);
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useCreateDashboardMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: CreateDashboardInput) => {
      const res = await http.post<DashboardLayoutDTO>(API_ROUTES.DASHBOARDS, payload);
      return res.data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      toast({
        variant: 'success',
        title: 'Dashboard created',
        description: `"${created.name}" is ready to customize.`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not create dashboard',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useUpdateDashboardMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateDashboardInput }) => {
      const res = await http.patch<DashboardLayoutDTO>(`${API_ROUTES.DASHBOARDS}/${id}`, patch);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      toast({ variant: 'success', title: 'Dashboard updated' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update dashboard',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useDeleteDashboardMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.delete<{ deleted: true }>(`${API_ROUTES.DASHBOARDS}/${id}`);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      toast({ variant: 'info', title: 'Dashboard deleted' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not delete dashboard',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useSaveDashboardLayoutMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      dashboardId,
      payload,
    }: {
      dashboardId: string;
      payload: PatchDashboardLayoutInput;
    }) => {
      const res = await http.patch<DashboardLayoutDTO>(
        `${API_ROUTES.DASHBOARDS}/${dashboardId}/layout`,
        payload,
      );
      return res.data;
    },
    onMutate: async ({ dashboardId, payload }) => {
      await queryClient.cancelQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      const previous = queryClient.getQueryData<DashboardLayoutDTO[]>(
        INSIGHTS_QUERY_KEYS.dashboards(),
      );
      if (previous) {
        queryClient.setQueryData<DashboardLayoutDTO[]>(
          INSIGHTS_QUERY_KEYS.dashboards(),
          previous.map((dash) =>
            dash.id === dashboardId ? { ...dash, widgets: payload.widgets } : dash,
          ),
        );
      }
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(INSIGHTS_QUERY_KEYS.dashboards(), ctx.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not save layout',
        description: err instanceof Error ? err.message : 'Changes were rolled back.',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
    },
  });
}

export function useAddDashboardWidgetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      dashboardId,
      widget,
    }: {
      dashboardId: string;
      widget: AddDashboardWidgetInput;
    }) => {
      const res = await http.post<DashboardLayoutDTO>(
        `${API_ROUTES.DASHBOARDS}/${dashboardId}/widgets`,
        widget,
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
      toast({ variant: 'success', title: 'Pinned to dashboard' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not pin widget',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });
}

export function useRemoveDashboardWidgetMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ dashboardId, widgetId }: { dashboardId: string; widgetId: string }) => {
      const res = await http.delete<DashboardLayoutDTO>(
        `${API_ROUTES.DASHBOARDS}/${dashboardId}/widgets/${widgetId}`,
      );
      return res.data;
    },
    onMutate: async ({ dashboardId, widgetId }) => {
      await queryClient.cancelQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      const previous = queryClient.getQueryData<DashboardLayoutDTO[]>(
        INSIGHTS_QUERY_KEYS.dashboards(),
      );
      if (previous) {
        queryClient.setQueryData<DashboardLayoutDTO[]>(
          INSIGHTS_QUERY_KEYS.dashboards(),
          previous.map((dash) =>
            dash.id === dashboardId
              ? { ...dash, widgets: dash.widgets.filter((w) => w.id !== widgetId) }
              : dash,
          ),
        );
      }
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(INSIGHTS_QUERY_KEYS.dashboards(), ctx.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not remove widget',
        description: err instanceof Error ? err.message : 'Changes were rolled back.',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.dashboards() });
      void queryClient.invalidateQueries({ queryKey: INSIGHTS_QUERY_KEYS.all });
    },
  });
}

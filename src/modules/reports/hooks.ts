'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReportType } from '@/constants/reports';
import { API_ROUTES } from '@/constants/routes';
import { useToast } from '@/components/ui/toast';
import { http } from '@/lib/http';
import type {
  CreateSavedReportInput,
  CreateScheduleInput,
  CreateShareLinkInput,
  ExportReportInput,
  ReportConfigInput,
  ReportResultDTO,
  ReportScheduleDTO,
  ReportShareLinkDTO,
  SavedReportDTO,
  UpdateSavedReportInput,
  UpdateScheduleInput,
} from './schema';

export const REPORT_QUERY_KEYS = {
  all: ['reports'] as const,
  run: (type: ReportType, paramsKey: string) => ['reports', 'run', type, paramsKey] as const,
  saved: ['reports', 'saved'] as const,
  schedules: ['reports', 'schedules'] as const,
  shares: ['reports', 'shares'] as const,
  sharedToken: (token: string) => ['reports', 'shared-view', token] as const,
};

function buildReportQueryString(config: ReportConfigInput, savedReportId?: string): string {
  const params = new URLSearchParams();
  params.set('datePreset', config.datePreset);
  if (config.from) params.set('from', config.from);
  if (config.to) params.set('to', config.to);
  if (config.financialYearStart) params.set('financialYearStart', String(config.financialYearStart));
  params.set('compare', config.compare);
  params.set('groupBy', config.groupBy);
  params.set('metric', config.metric);
  params.set('dataSource', config.dataSource);
  params.set('chartType', config.chartType);
  if (config.filters.accountIds.length > 0) {
    params.set('accountIds', config.filters.accountIds.join(','));
  }
  if (config.filters.categoryIds.length > 0) {
    params.set('categoryIds', config.filters.categoryIds.join(','));
  }
  if (config.filters.tags.length > 0) {
    params.set('tags', config.filters.tags.join(','));
  }
  if (config.filters.deductibleCategoryIds.length > 0) {
    params.set('deductibleCategoryIds', config.filters.deductibleCategoryIds.join(','));
  }
  if (config.filters.minAmountMinor !== undefined) {
    params.set('minAmountMinor', String(config.filters.minAmountMinor));
  }
  if (config.filters.maxAmountMinor !== undefined) {
    params.set('maxAmountMinor', String(config.filters.maxAmountMinor));
  }
  if (config.filters.search) params.set('search', config.filters.search);
  if (savedReportId) params.set('savedReportId', savedReportId);
  return params.toString();
}

export function useReportQuery(
  reportType: ReportType,
  config: ReportConfigInput,
  options?: { savedReportId?: string; enabled?: boolean },
) {
  const queryString = buildReportQueryString(config, options?.savedReportId);

  return useQuery({
    queryKey: REPORT_QUERY_KEYS.run(reportType, queryString),
    queryFn: async ({ signal }) => {
      const res = await http.get<ReportResultDTO>(
        `${API_ROUTES.REPORTS}/${reportType}?${queryString}`,
        { signal },
      );
      return res.data;
    },
    enabled: options?.enabled ?? true,
    staleTime: 45_000,
  });
}

export function useSavedReportsQuery() {
  return useQuery({
    queryKey: REPORT_QUERY_KEYS.saved,
    queryFn: async ({ signal }) => {
      const res = await http.get<SavedReportDTO[]>(`${API_ROUTES.REPORTS_SAVED}?limit=50`, {
        signal,
      });
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useCreateSavedReportMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateSavedReportInput) => {
      const res = await http.post<SavedReportDTO>(API_ROUTES.REPORTS_SAVED, input);
      return res.data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.saved });
      toast({
        variant: 'success',
        title: 'Report saved',
        description: `"${created.name}" is now available in your saved reports.`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Could not save report',
        description: error.message,
      });
    },
  });
}

export function useUpdateSavedReportMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateSavedReportInput }) => {
      const res = await http.patch<SavedReportDTO>(`${API_ROUTES.REPORTS_SAVED}/${id}`, input);
      return res.data;
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.saved });
      toast({
        variant: 'success',
        title: 'Saved report updated',
        description: `"${updated.name}" changes saved.`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Update failed',
        description: error.message,
      });
    },
  });
}

export function useDeleteSavedReportMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.delete<{ id: string; deleted: boolean }>(
        `${API_ROUTES.REPORTS_SAVED}/${id}`,
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.saved });
      toast({
        variant: 'success',
        title: 'Saved report deleted',
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: error.message,
      });
    },
  });
}

export function useExportReportMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: ExportReportInput) => {
      const response = await fetch(API_ROUTES.REPORTS_EXPORT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify(input),
      });

      if (!response.ok) {
        let message = `Export failed (${response.status})`;
        try {
          const json = (await response.json()) as { error?: { message?: string } };
          if (json.error?.message) message = json.error.message;
        } catch {
          // Non-JSON error body
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `finflow-report.${input.format}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      return { filename, format: input.format };
    },
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: `${res.format.toUpperCase()} exported`,
        description: `Downloaded ${res.filename}`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Export failed',
        description: error.message,
      });
    },
  });
}

export function useReportSchedulesQuery() {
  return useQuery({
    queryKey: REPORT_QUERY_KEYS.schedules,
    queryFn: async ({ signal }) => {
      const res = await http.get<ReportScheduleDTO[]>(API_ROUTES.REPORTS_SCHEDULE, { signal });
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useCreateScheduleMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateScheduleInput) => {
      const res = await http.post<ReportScheduleDTO>(API_ROUTES.REPORTS_SCHEDULE, input);
      return res.data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.schedules });
      toast({
        variant: 'success',
        title: 'Report scheduled',
        description: `${created.frequency === 'weekly' ? 'Weekly' : 'Monthly'} PDF will be emailed to ${created.recipientEmail}.`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Could not schedule report',
        description: error.message,
      });
    },
  });
}

export function useUpdateScheduleMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateScheduleInput }) => {
      const res = await http.patch<ReportScheduleDTO>(`${API_ROUTES.REPORTS_SCHEDULE}/${id}`, input);
      return res.data;
    },
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: REPORT_QUERY_KEYS.schedules });
      const previous = queryClient.getQueryData<ReportScheduleDTO[]>(REPORT_QUERY_KEYS.schedules);
      if (previous && input.active !== undefined) {
        queryClient.setQueryData<ReportScheduleDTO[]>(
          REPORT_QUERY_KEYS.schedules,
          previous.map((item) => (item.id === id ? { ...item, active: input.active! } : item)),
        );
      }
      return { previous };
    },
    onError: (error: Error, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(REPORT_QUERY_KEYS.schedules, ctx.previous);
      }
      toast({
        variant: 'error',
        title: 'Schedule update failed',
        description: error.message,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.schedules });
    },
  });
}

export function useDeleteScheduleMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.delete<{ id: string; deleted: boolean }>(
        `${API_ROUTES.REPORTS_SCHEDULE}/${id}`,
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.schedules });
      toast({ variant: 'success', title: 'Schedule removed' });
    },
    onError: (error: Error) => {
      toast({ variant: 'error', title: 'Delete failed', description: error.message });
    },
  });
}

export function useReportShareLinksQuery() {
  return useQuery({
    queryKey: REPORT_QUERY_KEYS.shares,
    queryFn: async ({ signal }) => {
      const res = await http.get<ReportShareLinkDTO[]>(API_ROUTES.REPORTS_SHARE, { signal });
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useCreateShareLinkMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateShareLinkInput) => {
      const res = await http.post<ReportShareLinkDTO>(API_ROUTES.REPORTS_SHARE, input);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.shares });
      toast({
        variant: 'success',
        title: 'Signed share link created',
        description: 'Copy the expiring read-only URL to share this report safely.',
      });
    },
    onError: (error: Error) => {
      toast({ variant: 'error', title: 'Could not create share link', description: error.message });
    },
  });
}

export function useRevokeShareLinkMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.delete<{ id: string; revoked: boolean }>(
        `${API_ROUTES.REPORTS_SHARE}/${id}`,
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEYS.shares });
      toast({ variant: 'success', title: 'Share link revoked' });
    },
    onError: (error: Error) => {
      toast({ variant: 'error', title: 'Revoke failed', description: error.message });
    },
  });
}

export function useSharedReportViewQuery(token: string) {
  return useQuery({
    queryKey: REPORT_QUERY_KEYS.sharedToken(token),
    queryFn: async ({ signal }) => {
      const res = await http.get<{
        title: string;
        expiresAt: string;
        report: ReportResultDTO;
      }>(`${API_ROUTES.REPORTS_SHARE}/${encodeURIComponent(token)}`, { signal });
      return res.data;
    },
    enabled: token.length >= 16,
    retry: false,
  });
}

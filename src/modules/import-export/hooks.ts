'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import type {
  ExportEntityType,
  ExportFormat,
  ImportEntityType,
  ImportJobStatus,
  TemplateType,
} from '@/constants/import-export';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type {
  AiReviewRequestInput,
  AiReviewResponseDTO,
  CommitImportInput,
  CommitImportResponseDTO,
  ErrorReportRequestInput,
  ImportJobDTO,
  ParseImportResponseDTO,
  RestoreBackupRequestInput,
  RestoreBackupResponseDTO,
  ValidateImportInput,
  ValidateImportResponseDTO,
} from './schema';

export const importExportQueryKeys = {
  all: ['import-export'] as const,
  jobs: (params: {
    page?: number;
    limit?: number;
    targetType?: string;
    status?: ImportJobStatus;
  }) => ['import-export', 'jobs', params] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

/**
 * Triggers a client-side file download from an authenticated Blob response.
 */
export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function invalidateAllFinanceQueries(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: importExportQueryKeys.all }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['accounts'] }),
    queryClient.invalidateQueries({ queryKey: ['categories'] }),
    queryClient.invalidateQueries({ queryKey: ['tags'] }),
    queryClient.invalidateQueries({ queryKey: ['income'] }),
    queryClient.invalidateQueries({ queryKey: ['expenses'] }),
    queryClient.invalidateQueries({ queryKey: ['budgets'] }),
    queryClient.invalidateQueries({ queryKey: ['bills'] }),
    queryClient.invalidateQueries({ queryKey: ['calendar'] }),
    queryClient.invalidateQueries({ queryKey: ['loans'] }),
    queryClient.invalidateQueries({ queryKey: ['investments'] }),
    queryClient.invalidateQueries({ queryKey: ['networth'] }),
    queryClient.invalidateQueries({ queryKey: ['reports'] }),
    queryClient.invalidateQueries({ queryKey: ['insights'] }),
    queryClient.invalidateQueries({ queryKey: ['activity'] }),
    queryClient.invalidateQueries({ queryKey: ['advisor'] }),
  ]);
}

export function useImportJobsQuery(
  params: { page?: number; limit?: number; targetType?: string; status?: ImportJobStatus } = {},
) {
  return useQuery({
    queryKey: importExportQueryKeys.jobs(params),
    queryFn: async () => {
      const res = await http.get<ImportJobDTO[]>(API_ROUTES.IMPORT_JOBS, {
        params: {
          page: params.page ?? 1,
          limit: params.limit ?? 15,
          targetType: params.targetType || undefined,
          status: params.status || undefined,
        },
      });
      return {
        items: res.data,
        pagination: res.meta.pagination,
      };
    },
  });
}

export function useDownloadTemplateMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (type: TemplateType) => {
      const result = await http.downloadBlob(API_ROUTES.IMPORT_TEMPLATE, {
        params: { type },
        fallbackFilename: `finflow-template-${type}.xlsx`,
      });
      triggerBrowserDownload(result.blob, result.filename);
      return result.filename;
    },
    onSuccess: (filename) => {
      toast({ title: 'Sample template downloaded', description: filename, variant: 'success' });
    },
    onError: (error) => {
      toast({
        title: 'Template download failed',
        description: getErrorMessage(error, 'Could not generate template'),
        variant: 'error',
      });
    },
  });
}

export function useParseImportMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: {
      file: File;
      targetType: ImportEntityType;
      sheetName?: string;
    }) => {
      const formData = new FormData();
      formData.append('file', payload.file);
      formData.append('targetType', payload.targetType);
      if (payload.sheetName) {
        formData.append('sheetName', payload.sheetName);
      }
      const res = await http.postFormData<ParseImportResponseDTO>(
        API_ROUTES.IMPORT_PARSE,
        formData,
        { timeoutMs: 30_000 },
      );
      return res.data;
    },
    onError: (error) => {
      toast({
        title: 'Could not parse file',
        description: getErrorMessage(error, 'Check that the file is a valid .xlsx, .csv, or .json'),
        variant: 'error',
      });
    },
  });
}

export function useAiReviewImportMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: AiReviewRequestInput) => {
      const res = await http.post<AiReviewResponseDTO>(API_ROUTES.IMPORT_AI_REVIEW, payload, {
        timeoutMs: 45_000,
      });
      return res.data;
    },
    onError: (error) => {
      toast({
        title: 'AI review failed',
        description: getErrorMessage(error, 'Could not analyze import rows'),
        variant: 'error',
      });
    },
  });
}

export function useValidateImportMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: ValidateImportInput) => {
      const res = await http.post<ValidateImportResponseDTO>(API_ROUTES.IMPORT_VALIDATE, payload, {
        timeoutMs: 30_000,
      });
      return res.data;
    },
    onError: (error) => {
      toast({
        title: 'Validation failed',
        description: getErrorMessage(error, 'Could not validate rows'),
        variant: 'error',
      });
    },
  });
}

export function useCommitImportMutation(options: { silent?: boolean } = {}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CommitImportInput) => {
      const res = await http.post<CommitImportResponseDTO>(API_ROUTES.IMPORT_COMMIT, payload, {
        timeoutMs: 60_000,
      });
      return res.data;
    },
    onSuccess: async (data) => {
      if (options.silent) return;
      await invalidateAllFinanceQueries(queryClient);
      toast({
        title: 'Import completed',
        description: `${data.counts.imported} imported, ${data.counts.overwritten} overwritten, ${data.counts.skipped} skipped.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      if (options.silent) return;
      toast({
        title: 'Import failed',
        description: getErrorMessage(error, 'Transaction rolled back safely'),
        variant: 'error',
      });
    },
  });
}

export function useDownloadErrorReportMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: ErrorReportRequestInput) => {
      const result = await http.postBlob(API_ROUTES.IMPORT_ERROR_REPORT, payload, {
        fallbackFilename: 'finflow-error-report.xlsx',
      });
      triggerBrowserDownload(result.blob, result.filename);
      return result.filename;
    },
    onSuccess: (filename) => {
      toast({ title: 'Error report downloaded', description: filename, variant: 'success' });
    },
    onError: (error) => {
      toast({
        title: 'Error report failed',
        description: getErrorMessage(error, 'Could not build error report'),
        variant: 'error',
      });
    },
  });
}

export function useUndoImportJobMutation() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (jobId: string) => {
      const res = await http.post<ImportJobDTO>(`${API_ROUTES.IMPORT_JOBS}/${jobId}/undo`);
      return res.data;
    },
    onSuccess: async (job) => {
      await invalidateAllFinanceQueries(queryClient);
      toast({
        title: 'Import undone',
        description: `Records from "${job.fileName}" were soft-deleted and balances restored.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Undo failed',
        description: getErrorMessage(error, 'Could not undo this import job'),
        variant: 'error',
      });
    },
  });
}

export function useExportDataMutation() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (params: {
      type: ExportEntityType;
      format: ExportFormat;
      from?: string;
      to?: string;
      accountId?: string;
      categoryId?: string;
    }) => {
      const result = await http.downloadBlob(API_ROUTES.EXPORT, {
        params: {
          type: params.type,
          format: params.format,
          from: params.from || undefined,
          to: params.to || undefined,
          accountId: params.accountId || undefined,
          categoryId: params.categoryId || undefined,
        },
        fallbackFilename: `finflow-${params.type}.${params.format}`,
      });
      triggerBrowserDownload(result.blob, result.filename);
      return result.filename;
    },
    onSuccess: (filename) => {
      toast({ title: 'Export ready', description: filename, variant: 'success' });
    },
    onError: (error) => {
      toast({
        title: 'Export failed',
        description: getErrorMessage(error, 'Could not generate export file'),
        variant: 'error',
      });
    },
  });
}

export function useRestoreBackupMutation(options: { silent?: boolean } = {}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: RestoreBackupRequestInput) => {
      const res = await http.post<RestoreBackupResponseDTO>(API_ROUTES.IMPORT_RESTORE, payload, {
        timeoutMs: 60_000,
      });
      return res.data;
    },
    onSuccess: async (data) => {
      if (options.silent) return;
      await invalidateAllFinanceQueries(queryClient);
      const total =
        data.counts.accounts +
        data.counts.categories +
        data.counts.income +
        data.counts.expenses +
        data.counts.budgets +
        data.counts.loans +
        data.counts.loanPayments +
        data.counts.holdings +
        data.counts.investmentTransactions +
        data.counts.goals;
      toast({
        title: 'Backup restored',
        description: `${total} records restored (${data.mode} mode)${data.counts.skipped > 0 ? ` · ${data.counts.skipped} skipped` : ''}.`,
        variant: data.warningsCount && data.warningsCount > 0 ? 'warning' : 'success',
      });
    },
    onError: (error) => {
      if (options.silent) return;
      toast({
        title: 'Restore failed',
        description: getErrorMessage(error, 'Backup validation or transaction failed'),
        variant: 'error',
      });
    },
  });
}

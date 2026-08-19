'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  DocumentDTO,
  DocumentsListResponseDTO,
  ListDocumentsQuery,
  SignedDownloadUrlDTO,
} from './schema';

export const DOCUMENTS_QUERY_KEYS = {
  all: ['documents'] as const,
  list: (query: Partial<ListDocumentsQuery>) => ['documents', 'list', query] as const,
  detail: (id: string) => ['documents', 'detail', id] as const,
};

export function useDocumentsQuery(query: Partial<ListDocumentsQuery>) {
  return useQuery({
    queryKey: DOCUMENTS_QUERY_KEYS.list(query),
    queryFn: async () => {
      const res = await http.get<DocumentsListResponseDTO>(API_ROUTES.DOCUMENTS, {
        params: {
          page: query.page ?? 1,
          limit: query.limit ?? 24,
          search: query.search,
          type: query.type,
          tag: query.tag,
          linkedType: query.linkedType,
          linkedId: query.linkedId,
          expiryFilter: query.expiryFilter ?? 'all',
          sortBy: query.sortBy ?? 'createdAt',
          sortOrder: query.sortOrder ?? 'desc',
        },
      });
      return res.data;
    },
  });
}

export interface UploadDocumentMutationVars {
  formData?: FormData;
  jsonPayload?: Record<string, unknown>;
  onProgress?: (percent: number) => void;
}

export function useCreateDocumentMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ formData, jsonPayload, onProgress }: UploadDocumentMutationVars) => {
      if (jsonPayload) {
        const res = await http.post<DocumentDTO>(API_ROUTES.DOCUMENTS, jsonPayload);
        return res.data;
      }
      if (!formData) {
        throw new Error('Missing document upload payload');
      }
      const res = await http.uploadFormDataWithProgress<DocumentDTO>(
        'POST',
        API_ROUTES.DOCUMENTS,
        formData,
        { onProgress },
      );
      return res.data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'Document uploaded',
        description: `"${created.title}" is safely stored in your vault.`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Upload failed',
        description: error.message,
      });
    },
  });
}

export interface UpdateDocumentMutationVars {
  id: string;
  formData?: FormData;
  jsonPayload?: Record<string, unknown>;
  onProgress?: (percent: number) => void;
}

export function useUpdateDocumentMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, formData, jsonPayload, onProgress }: UpdateDocumentMutationVars) => {
      if (jsonPayload) {
        const res = await http.patch<DocumentDTO>(`${API_ROUTES.DOCUMENTS}/${id}`, jsonPayload);
        return res.data;
      }
      if (!formData) {
        throw new Error('Missing document update payload');
      }
      const res = await http.uploadFormDataWithProgress<DocumentDTO>(
        'PATCH',
        `${API_ROUTES.DOCUMENTS}/${id}`,
        formData,
        { onProgress },
      );
      return res.data;
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'Document updated',
        description: `"${updated.title}" has been saved.`,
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

export function useRestoreDocumentMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.patch<DocumentDTO>(`${API_ROUTES.DOCUMENTS}/${id}`, {
        restore: true,
      });
      return res.data;
    },
    onSuccess: (restored) => {
      void queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'Document restored',
        description: `"${restored.title}" is back in your vault.`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Restore failed',
        description: error.message,
      });
    },
  });
}

export function useDeleteDocumentMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const restoreMutation = useRestoreDocumentMutation();

  return useMutation({
    mutationFn: async (doc: { id: string; title: string }) => {
      await http.delete<{ deleted: true; id: string }>(`${API_ROUTES.DOCUMENTS}/${doc.id}`);
      return doc;
    },
    onSuccess: (doc) => {
      void queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEYS.all });
      toast({
        variant: 'info',
        title: 'Document moved to trash',
        description: `"${doc.title}" was deleted.`,
        actionLabel: 'Undo',
        onAction: () => {
          restoreMutation.mutate(doc.id);
        },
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

export function useSignedDocumentUrlMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (params: {
      id: string;
      disposition: 'inline' | 'attachment';
    }) => {
      const res = await http.get<SignedDownloadUrlDTO>(
        `${API_ROUTES.DOCUMENTS}/${params.id}/download`,
        {
          params: {
            sign: '1',
            disposition: params.disposition,
          },
        },
      );
      return res.data;
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Could not prepare download link',
        description: error.message,
      });
    },
  });
}

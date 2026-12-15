'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { MEDIA_RULES, type MediaUploadKind } from '@/constants/media';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type {
  DeliveryUrlOptions,
  MediaAssetDTO,
  MediaLinkedEntity,
  MediaUsageDTO,
  RegisterMediaUploadInput,
  SignMediaUploadInput,
  SignedMediaUploadDTO,
} from './schema';

export const MEDIA_QUERY_KEYS = {
  usage: ['media', 'usage'] as const,
};

export interface UploadMediaWithProgressInput {
  kind: MediaUploadKind;
  file: File;
  linkedEntity?: MediaLinkedEntity;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

function inferFormat(file: File): string {
  const nameParts = file.name.split('.');
  if (nameParts.length > 1) {
    const ext = nameParts[nameParts.length - 1]?.toLowerCase() ?? '';
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  if (file.type === 'image/jpeg') return 'jpg';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type === 'text/csv') return 'csv';
  return '';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

function uploadToCloudinaryWithXhr(
  signed: SignedMediaUploadDTO,
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<{
  public_id: string;
  resource_type?: 'image' | 'raw' | 'video';
  format: string;
  bytes: number;
  width?: number;
  height?: number;
}> {
  if (!signed.uploadUrl || !signed.signature || !signed.apiKey) {
    throw new Error('Missing Cloudinary upload signature parameters');
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();

    formData.append('file', file);
    formData.append('api_key', signed.apiKey ?? '');
    formData.append('timestamp', String(signed.timestamp));
    formData.append('signature', signed.signature ?? '');

    for (const [key, value] of Object.entries(signed.signedParams)) {
      if (key !== 'timestamp') {
        formData.append(key, String(value));
      }
    }

    const handleAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload canceled', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Upload canceled', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(95, Math.max(5, Math.round((event.loaded / event.total) * 90)));
        onProgress(pct);
      }
    });

    xhr.addEventListener('load', () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            public_id: string;
            resource_type?: 'image' | 'raw' | 'video';
            format: string;
            bytes: number;
            width?: number;
            height?: number;
          };
          resolve(parsed);
        } catch {
          reject(new Error('Invalid response from media storage'));
        }
      } else {
        reject(new Error(`Direct media upload failed with status ${xhr.status}`));
      }
    });

    xhr.addEventListener('error', () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      reject(new Error('Network error while uploading file'));
    });

    xhr.open('POST', signed.uploadUrl ?? '');
    xhr.send(formData);
  });
}

/**
 * Executes the full signed-upload lifecycle:
 * 1) POST /api/media/sign -> 2) Direct browser upload to Cloudinary (or local fallback) -> 3) POST /api/media/register.
 */
export async function uploadMediaAsset(
  input: UploadMediaWithProgressInput,
): Promise<MediaAssetDTO> {
  const rule = MEDIA_RULES[input.kind];
  if (input.file.size > rule.maxBytes) {
    const maxMb = (rule.maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
    throw new Error(`${rule.label} must be ${maxMb} MB or smaller`);
  }

  input.onProgress?.(5);

  const signPayload: SignMediaUploadInput = {
    kind: input.kind,
    fileName: input.file.name,
    mimeType: input.file.type || 'application/octet-stream',
    sizeBytes: input.file.size,
    format: inferFormat(input.file),
  };

  const signedRes = await http.post<SignedMediaUploadDTO>(API_ROUTES.MEDIA_SIGN, signPayload, {
    signal: input.signal,
  });
  const signed = signedRes.data;

  if (input.signal?.aborted) {
    throw new DOMException('Upload canceled', 'AbortError');
  }

  let registerPayload: RegisterMediaUploadInput;

  if (signed.mode === 'cloudinary' && signed.uploadUrl) {
    const cloudResult = await uploadToCloudinaryWithXhr(
      signed,
      input.file,
      input.onProgress,
      input.signal,
    );
    input.onProgress?.(96);
    registerPayload = {
      intentId: signed.intentId,
      publicId: cloudResult.public_id,
      resourceType: cloudResult.resource_type,
      format: cloudResult.format || inferFormat(input.file),
      bytes: cloudResult.bytes || input.file.size,
      width: cloudResult.width ?? null,
      height: cloudResult.height ?? null,
      originalName: input.file.name,
      mimeType: input.file.type || undefined,
      linkedEntity: input.linkedEntity,
    };
  } else {
    input.onProgress?.(45);
    const localDataUrl = await readFileAsDataUrl(input.file);
    input.onProgress?.(85);
    registerPayload = {
      intentId: signed.intentId,
      publicId: signed.publicId,
      resourceType: signed.resourceType === 'raw' ? 'raw' : 'image',
      format: inferFormat(input.file),
      bytes: input.file.size,
      originalName: input.file.name,
      mimeType: input.file.type || undefined,
      localDataUrl,
      linkedEntity: input.linkedEntity,
    };
  }

  const assetRes = await http.post<MediaAssetDTO>(API_ROUTES.MEDIA_REGISTER, registerPayload, {
    signal: input.signal,
  });
  input.onProgress?.(100);
  return assetRes.data;
}

export function useMediaUsageQuery(enabled = true) {
  return useQuery({
    queryKey: MEDIA_QUERY_KEYS.usage,
    queryFn: async () => {
      const res = await http.get<MediaUsageDTO>(API_ROUTES.MEDIA_USAGE);
      return res.data;
    },
    enabled,
    staleTime: 60_000,
  });
}

export function useUploadMediaMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: uploadMediaAsset,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MEDIA_QUERY_KEYS.usage });
    },
    onError: (error: Error) => {
      if (error.name !== 'AbortError') {
        toast({
          variant: 'error',
          title: 'Upload failed',
          description: error.message || 'Could not complete media upload.',
        });
      }
    },
  });
}

export function useDeleteMediaMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (mediaId: string) => {
      const res = await http.delete<{ deleted: boolean; mediaId: string }>(
        `${API_ROUTES.MEDIA}/${mediaId}`,
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: MEDIA_QUERY_KEYS.usage });
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Failed to delete media asset',
        description: error.message,
      });
    },
  });
}

export function useMediaDeliveryUrlMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ mediaId, options }: { mediaId: string; options?: DeliveryUrlOptions }) => {
      const params = new URLSearchParams();
      if (options?.width) params.set('width', String(options.width));
      if (options?.height) params.set('height', String(options.height));
      if (options?.crop) params.set('crop', options.crop);
      if (options?.page) params.set('page', String(options.page));
      if (options?.format) params.set('format', options.format);
      if (options?.attachment) params.set('attachment', 'true');
      const qs = params.toString();
      const res = await http.get<{ url: string; mediaId: string }>(
        `${API_ROUTES.MEDIA}/${mediaId}/url${qs ? `?${qs}` : ''}`,
      );
      return res.data;
    },
    onError: (error: Error) => {
      toast({
        variant: 'error',
        title: 'Preview unavailable',
        description: error.message || 'Could not generate secure media URL.',
      });
    },
  });
}

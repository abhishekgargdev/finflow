import { z } from 'zod';
import {
  MEDIA_DELIVERY_TYPES,
  MEDIA_LINKED_ENTITY_TYPES,
  MEDIA_STATUSES,
  MEDIA_UPLOAD_KINDS,
} from '@/constants/media';

export const mediaUploadKindSchema = z.enum(MEDIA_UPLOAD_KINDS);
export const mediaDeliveryTypeSchema = z.enum(MEDIA_DELIVERY_TYPES);
export const mediaStatusSchema = z.enum(MEDIA_STATUSES);
export const mediaLinkedEntityTypeSchema = z.enum(MEDIA_LINKED_ENTITY_TYPES);

export const mediaLinkedEntitySchema = z.object({
  entityType: mediaLinkedEntityTypeSchema,
  entityId: z.string().trim().min(1).max(120),
});

export const signMediaUploadSchema = z.object({
  kind: mediaUploadKindSchema,
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive(),
  format: z.string().trim().min(1).max(16).optional(),
});

export const registerMediaUploadSchema = z.object({
  intentId: z.string().trim().min(1).max(120),
  publicId: z.string().trim().min(3).max(260),
  resourceType: z.enum(['image', 'raw', 'video']).optional(),
  format: z.string().trim().min(1).max(16),
  bytes: z.number().int().positive(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  originalName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(3).max(120).optional(),
  localDataUrl: z.string().max(15_000_000).optional(),
  linkedEntity: mediaLinkedEntitySchema.optional(),
});

export const mediaIdParamSchema = z.object({
  id: z.string().trim().min(1).max(120),
});

export const deliveryUrlQuerySchema = z.object({
  width: z.coerce.number().int().positive().max(4000).optional(),
  height: z.coerce.number().int().positive().max(4000).optional(),
  crop: z.enum(['fill', 'fit', 'limit', 'thumb', 'scale']).optional(),
  gravity: z.enum(['auto', 'face', 'center']).optional(),
  format: z.enum(['auto', 'jpg', 'png', 'webp', 'avif']).optional(),
  page: z.coerce.number().int().positive().max(500).optional(),
  attachment: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((value) => value === true || value === 'true' || value === '1'),
});

export type SignMediaUploadInput = z.infer<typeof signMediaUploadSchema>;
export type RegisterMediaUploadInput = z.infer<typeof registerMediaUploadSchema>;
export type MediaLinkedEntity = z.infer<typeof mediaLinkedEntitySchema>;
export type DeliveryUrlOptions = Omit<z.infer<typeof deliveryUrlQuerySchema>, 'attachment'> & {
  attachment?: boolean;
};

export interface SignedMediaUploadDTO {
  mode: 'cloudinary' | 'local';
  intentId: string;
  kind: z.infer<typeof mediaUploadKindSchema>;
  folder: string;
  publicId: string;
  resourceType: 'image' | 'raw' | 'auto';
  deliveryType: z.infer<typeof mediaDeliveryTypeSchema>;
  allowedFormats: string[];
  maxFileSizeBytes: number;
  uploadUrl: string | null;
  cloudName: string | null;
  apiKey: string | null;
  signature: string | null;
  timestamp: number;
  signedParams: Record<string, string | number>;
}

export interface MediaAssetDTO {
  id: string;
  workspaceId: string;
  userId: string;
  kind: z.infer<typeof mediaUploadKindSchema>;
  publicId: string;
  folder: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: z.infer<typeof mediaDeliveryTypeSchema>;
  format: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  originalName: string;
  deliveryUrl: string;
  thumbnailUrl: string | null;
  linkedEntity: MediaLinkedEntity | null;
  status: z.infer<typeof mediaStatusSchema>;
  temporary: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface MediaUsageBreakdownItem {
  kind: z.infer<typeof mediaUploadKindSchema>;
  count: number;
  bytes: number;
}

export interface MediaUsageDTO {
  workspaceUsedBytes: number;
  workspaceAssetsCount: number;
  breakdown: MediaUsageBreakdownItem[];
  cloudinaryConfigured: boolean;
  planName: string | null;
  planUsedBytes: number;
  planLimitBytes: number;
  usagePct: number;
  warningThresholdPct: number;
  isNearLimit: boolean;
  resourcesCount: number | null;
}

export function extractFileExtension(fileName: string): string {
  const cleaned = fileName.trim().toLowerCase();
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot < 0 || lastDot === cleaned.length - 1) {
    return '';
  }
  return cleaned.slice(lastDot + 1);
}

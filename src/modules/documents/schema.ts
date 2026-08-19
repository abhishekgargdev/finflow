import { z } from 'zod';
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_LIMITS,
  DOCUMENT_LINKED_ENTITY_TYPES,
  DOCUMENT_STORAGE_PROVIDERS,
  DOCUMENT_TYPES,
} from '@/constants/documents';

const objectIdRegex = /^[a-f0-9]{24}$/i;

export const documentTypeSchema = z.enum(DOCUMENT_TYPES);
export const documentLinkedEntityTypeSchema = z.enum(DOCUMENT_LINKED_ENTITY_TYPES);
export const documentAllowedMimeTypeSchema = z.enum(DOCUMENT_ALLOWED_MIME_TYPES);
export const documentStorageProviderSchema = z.enum(DOCUMENT_STORAGE_PROVIDERS);

export const documentLinkedEntitySchema = z.object({
  type: documentLinkedEntityTypeSchema,
  id: z.string().trim().min(1, 'Linked record ID is required').max(64),
});

export const documentTagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(DOCUMENT_LIMITS.MAX_TAG_LENGTH)
      .transform((tag) => tag.toLowerCase()),
  )
  .max(DOCUMENT_LIMITS.MAX_TAGS, `At most ${DOCUMENT_LIMITS.MAX_TAGS} tags are allowed`)
  .transform((tags) => Array.from(new Set(tags)));

const optionalExpiryDateSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const parsed = new Date(val);
    if (Number.isNaN(parsed.getTime())) {
      return 'INVALID_DATE' as const;
    }
    return parsed;
  })
  .refine((val) => val !== 'INVALID_DATE', {
    message: 'Expiry date must be a valid ISO date',
  });

export const createDocumentMetaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Document title is required')
    .max(DOCUMENT_LIMITS.MAX_TITLE_LENGTH),
  type: documentTypeSchema.default('other'),
  tags: documentTagsSchema.default([]),
  linkedEntity: documentLinkedEntitySchema.nullable().optional().default(null),
  expiryDate: optionalExpiryDateSchema.optional().default(null),
  notes: z
    .string()
    .trim()
    .max(DOCUMENT_LIMITS.MAX_NOTES_LENGTH)
    .optional()
    .default(''),
  mediaId: z.string().trim().min(1).max(120).optional(),
});

export const updateDocumentMetaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Document title is required')
    .max(DOCUMENT_LIMITS.MAX_TITLE_LENGTH)
    .optional(),
  type: documentTypeSchema.optional(),
  tags: documentTagsSchema.optional(),
  linkedEntity: documentLinkedEntitySchema.nullable().optional(),
  expiryDate: optionalExpiryDateSchema.optional(),
  notes: z.string().trim().max(DOCUMENT_LIMITS.MAX_NOTES_LENGTH).optional(),
  mediaId: z.string().trim().min(1).max(120).optional(),
});

export const documentIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid document identifier'),
});

export const listDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  search: z.string().trim().max(120).optional(),
  type: z.union([documentTypeSchema, z.literal('all')]).optional(),
  tag: z.string().trim().max(DOCUMENT_LIMITS.MAX_TAG_LENGTH).optional(),
  linkedType: documentLinkedEntityTypeSchema.optional(),
  linkedId: z.string().trim().max(64).optional(),
  expiryFilter: z.enum(['all', 'expiring_soon', 'expired', 'has_expiry']).default('all'),
  sortBy: z.enum(['createdAt', 'updatedAt', 'title', 'expiryDate', 'file.size']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const downloadDocumentQuerySchema = z.object({
  sign: z.enum(['1', 'true']).optional(),
  disposition: z.enum(['inline', 'attachment']).default('attachment'),
  exp: z.string().optional(),
  uid: z.string().optional(),
  sig: z.string().optional(),
});

export type CreateDocumentMetaInput = z.infer<typeof createDocumentMetaSchema>;
export type UpdateDocumentMetaInput = z.infer<typeof updateDocumentMetaSchema>;
export type ListDocumentsQuery = z.infer<typeof listDocumentsQuerySchema>;
export type DownloadDocumentQuery = z.infer<typeof downloadDocumentQuerySchema>;

export type DocumentExpiryStatus = 'none' | 'valid' | 'expiring_soon' | 'expired';

export interface DocumentFileDTO {
  url: string;
  name: string;
  size: number;
  mimeType: (typeof DOCUMENT_ALLOWED_MIME_TYPES)[number];
  storageProvider: (typeof DOCUMENT_STORAGE_PROVIDERS)[number];
  inlinePreviewable: boolean;
  mediaId?: string;
  thumbnailUrl?: string | null;
}

export interface DocumentLinkedEntityDTO {
  type: (typeof DOCUMENT_LINKED_ENTITY_TYPES)[number];
  id: string;
}

export interface DocumentDTO {
  id: string;
  title: string;
  type: (typeof DOCUMENT_TYPES)[number];
  tags: string[];
  linkedEntity: DocumentLinkedEntityDTO | null;
  file: DocumentFileDTO;
  expiryDate: string | null;
  expiryStatus: DocumentExpiryStatus;
  daysUntilExpiry: number | null;
  expiryReminderSentAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentsSummaryDTO {
  totalDocuments: number;
  totalSizeBytes: number;
  expiringSoonCount: number;
  expiredCount: number;
  storageProvider: (typeof DOCUMENT_STORAGE_PROVIDERS)[number];
}

export interface DocumentsListResponseDTO {
  items: DocumentDTO[];
  summary: DocumentsSummaryDTO;
  availableTags: string[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface SignedDownloadUrlDTO {
  url: string;
  expiresAt: string;
  disposition: 'inline' | 'attachment';
  inlinePreviewable: boolean;
  fileName: string;
  mimeType: string;
}

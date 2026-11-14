import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { TRASH_ENTITIES, TRASH_LIMITS, type TrashEntityType } from '@/constants/trash';

export const trashEntitySchema = z.enum(TRASH_ENTITIES);

export const listTrashQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRASH_LIMITS.MAX_PAGE_SIZE)
    .default(TRASH_LIMITS.DEFAULT_PAGE_SIZE),
  entity: trashEntitySchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export type ListTrashQuery = z.infer<typeof listTrashQuerySchema>;

export const trashItemParamsSchema = z.object({
  entity: trashEntitySchema,
  id: z.string().trim().min(1).max(80),
});

export type TrashItemParams = z.infer<typeof trashItemParamsSchema>;

export const trashItemDtoSchema = z.object({
  id: z.string(),
  entity: trashEntitySchema,
  entityLabel: z.string(),
  title: z.string(),
  subtitle: z.string(),
  amountMinor: z.number().int().nullable(),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).nullable(),
  affectsBalance: z.boolean(),
  deletedAt: z.string(),
  purgeAt: z.string(),
  daysRemaining: z.number().int().min(0),
  isExpiringSoon: z.boolean(),
  moduleHref: z.string(),
});

export type TrashItemDTO = z.infer<typeof trashItemDtoSchema>;

export interface TrashPaginationDTO {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface TrashListResponseDTO {
  items: TrashItemDTO[];
  countsByEntity: Partial<Record<TrashEntityType, number>>;
  totalDeleted: number;
  expiringSoonCount: number;
  retentionDays: number;
  pagination: TrashPaginationDTO;
}

export interface TrashRestoreResultDTO {
  entity: TrashEntityType;
  id: string;
  title: string;
  balanceUpdated: boolean;
  balanceDeltaMinor: number;
}

export interface TrashDeleteResultDTO {
  entity: TrashEntityType;
  id: string;
  deletedForever: true;
}

export interface TrashPurgeResultDTO {
  purgedTotal: number;
  cutoffIso: string;
  purgedByEntity: Partial<Record<TrashEntityType, number>>;
}

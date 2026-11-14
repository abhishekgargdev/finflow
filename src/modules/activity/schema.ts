import { z } from 'zod';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  AUDIT_LIMITS,
  type AuditAction,
  type AuditEntityType,
} from '@/constants/activity';

export const auditActionSchema = z.enum(AUDIT_ACTIONS);
export const auditEntitySchema = z.enum(AUDIT_ENTITIES);

export const listActivityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(AUDIT_LIMITS.MAX_PAGE_SIZE)
    .default(AUDIT_LIMITS.DEFAULT_PAGE_SIZE),
  entity: auditEntitySchema.optional(),
  action: auditActionSchema.optional(),
  search: z.string().trim().max(120).optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
});

export type ListActivityQuery = z.infer<typeof listActivityQuerySchema>;

export const entityHistoryParamsSchema = z.object({
  entity: auditEntitySchema,
  id: z.string().trim().min(1).max(80),
});

export type EntityHistoryParams = z.infer<typeof entityHistoryParamsSchema>;

export const auditFieldChangeSchema = z.object({
  field: z.string(),
  label: z.string(),
  before: z.string().nullable(),
  after: z.string().nullable(),
});

export type AuditFieldChangeDTO = z.infer<typeof auditFieldChangeSchema>;

export const auditLogDtoSchema = z.object({
  id: z.string(),
  entity: auditEntitySchema,
  entityId: z.string(),
  entityLabel: z.string(),
  action: auditActionSchema,
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  changes: z.array(auditFieldChangeSchema),
  ipHash: z.string(),
  userAgent: z.string(),
  createdAt: z.string(),
});

export type AuditLogDTO = z.infer<typeof auditLogDtoSchema>;

export interface ActivityPaginationDTO {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ActivityListResponseDTO {
  items: AuditLogDTO[];
  summary: {
    totalEvents: number;
    byAction: Partial<Record<AuditAction, number>>;
    byEntity: Partial<Record<AuditEntityType, number>>;
  };
  pagination: ActivityPaginationDTO;
}

export interface RecordHistoryResponseDTO {
  entity: AuditEntityType;
  entityId: string;
  entityLabel: string;
  items: AuditLogDTO[];
}

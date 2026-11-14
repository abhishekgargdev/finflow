import { AUDIT_ENTITY_LABELS, type AuditAction, type AuditEntityType } from '@/constants/activity';
import { logger } from '@/lib/logger';
import { getRequestContext, hashIpAddress, sanitizeUserAgent } from '@/lib/request-context';
import { computeFieldDiffs, sanitizeAuditSnapshot } from './calculations';
import type { AuditLogDocument } from './model';
import { activityRepository } from './repository';
import type {
  ActivityListResponseDTO,
  AuditLogDTO,
  ListActivityQuery,
  RecordHistoryResponseDTO,
} from './schema';

export interface RecordAuditEventInput {
  userId: string;
  entity: AuditEntityType;
  entityId: string;
  entityLabel?: string;
  action: AuditAction;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  /** Optional explicit IP (hashed automatically) when invoked outside HTTP context. */
  rawIp?: string | null;
  /** Optional explicit User-Agent when invoked outside HTTP context. */
  userAgent?: string | null;
}

function toAuditLogDTO(doc: AuditLogDocument): AuditLogDTO {
  return {
    id: String(doc._id),
    entity: doc.entity,
    entityId: doc.entityId,
    entityLabel: doc.entityLabel,
    action: doc.action,
    before: doc.before ?? null,
    after: doc.after ?? null,
    changes: (doc.changes ?? []).map((change) => ({
      field: change.field,
      label: change.label,
      before: change.before ?? null,
      after: change.after ?? null,
    })),
    ipHash: doc.ipHash,
    userAgent: doc.userAgent,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

/**
 * Single centralized audit trail writer & reader called from domain services.
 * Automatically captures hashed IP and User-Agent from AsyncLocalStorage request context
 * and fails safely so audit storage errors never abort financial mutations.
 */
class AuditService {
  async record(input: RecordAuditEventInput): Promise<void> {
    try {
      const reqCtx = getRequestContext();
      const ipHash = input.rawIp ? hashIpAddress(input.rawIp) : reqCtx?.ipHash ?? 'system';
      const userAgent = input.userAgent
        ? sanitizeUserAgent(input.userAgent)
        : reqCtx?.userAgent ?? 'system';

      const before = sanitizeAuditSnapshot(input.before);
      const after = sanitizeAuditSnapshot(input.after);
      const changes = computeFieldDiffs(before, after);

      const fallbackLabel = `${AUDIT_ENTITY_LABELS[input.entity]} #${input.entityId.slice(-6)}`;
      const entityLabel = (input.entityLabel ?? '').trim().slice(0, 160) || fallbackLabel;

      await activityRepository.create({
        userId: input.userId,
        entity: input.entity,
        entityId: input.entityId,
        entityLabel,
        action: input.action,
        before,
        after,
        changes,
        ipHash,
        userAgent,
      });
    } catch (error) {
      logger.warn('AuditService failed to persist audit event', {
        entity: input.entity,
        entityId: input.entityId,
        action: input.action,
        error,
      });
    }
  }

  async listActivity(userId: string, query: ListActivityQuery): Promise<ActivityListResponseDTO> {
    const result = await activityRepository.listForUser(userId, query);
    return {
      items: result.items.map(toAuditLogDTO),
      summary: result.summary,
      pagination: result.pagination,
    };
  }

  async getEntityHistory(
    userId: string,
    entity: AuditEntityType,
    entityId: string,
  ): Promise<RecordHistoryResponseDTO> {
    const docs = await activityRepository.findEntityHistory(userId, entity, entityId);
    const items = docs.map(toAuditLogDTO);
    const entityLabel =
      items[0]?.entityLabel ?? `${AUDIT_ENTITY_LABELS[entity]} #${entityId.slice(-6)}`;

    return {
      entity,
      entityId,
      entityLabel,
      items,
    };
  }
}

export const auditService = new AuditService();

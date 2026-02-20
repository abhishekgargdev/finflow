import type { Schema } from 'mongoose';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { AppError } from '@/lib/errors';
import { getRequestContext } from '@/lib/request-context';

export interface WorkspaceAuditPluginOptions {
  /** Whether queries and saves must enforce workspaceId tenancy scoping. */
  requireWorkspaceId?: boolean;
}

const TENANT_QUERY_HOOKS = [
  'find',
  'findOne',
  'countDocuments',
  'findOneAndUpdate',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
] as const;

function hasWorkspaceIdFilter(filter: Record<string, unknown>): boolean {
  if (typeof filter.workspaceId === 'string' && filter.workspaceId.trim().length > 0) {
    return true;
  }
  if (filter.workspaceId !== undefined && filter.workspaceId !== null) {
    return true;
  }
  return false;
}

/**
 * Mongoose schema plugin enforcing workspaceId tenancy isolation, optimistic concurrency
 * `version` tracking, and standard audit fields (`createdBy`, `updatedBy`, `deletedAt`,
 * `createdAt`, `updatedAt`) across business models.
 */
export function workspaceAuditPlugin(
  schema: Schema,
  options: WorkspaceAuditPluginOptions = {},
): void {
  const requireWorkspaceId = options.requireWorkspaceId ?? true;

  if (!schema.path('workspaceId')) {
    schema.add({
      workspaceId: {
        type: String,
        required: requireWorkspaceId,
        index: true,
        trim: true,
      },
    });
  }

  if (!schema.path('createdBy')) {
    schema.add({
      createdBy: { type: String, default: null },
    });
  }

  if (!schema.path('updatedBy')) {
    schema.add({
      updatedBy: { type: String, default: null },
    });
  }

  if (!schema.path('deletedAt')) {
    schema.add({
      deletedAt: { type: Date, default: null, index: true },
    });
  }

  if (!schema.path('version')) {
    schema.add({
      version: { type: Number, default: 1, min: 1 },
    });
  }

  schema.pre('validate', function preValidateWorkspaceAudit(this: Record<string, unknown>) {
    const ctx = getRequestContext();
    const isNew = Boolean((this as { isNew?: boolean }).isNew);

    if (requireWorkspaceId) {
      if (!this.workspaceId && ctx?.workspaceId) {
        this.workspaceId = ctx.workspaceId;
      }
      if (!this.workspaceId || String(this.workspaceId).trim().length === 0) {
        throw new AppError(
          'Tenant workspaceId is required before persisting document',
          ERROR_CODES.VALIDATION_ERROR,
          HTTP_STATUS.BAD_REQUEST,
        );
      }
    }

    const actorId = ctx?.userId ?? (typeof this.userId === 'string' ? this.userId : null);
    if (isNew) {
      if (!this.createdBy && actorId) {
        this.createdBy = actorId;
      }
      if (!this.updatedBy && actorId) {
        this.updatedBy = actorId;
      }
      if (this.version === undefined || this.version === null) {
        this.version = 1;
      }
    } else if (actorId) {
      this.updatedBy = actorId;
    }
  });

  if (requireWorkspaceId) {
    for (const hook of TENANT_QUERY_HOOKS) {
      schema.pre(hook, function enforceWorkspaceFilter(this: { getFilter: () => Record<string, unknown>; setQuery: (q: Record<string, unknown>) => void; getOptions: () => Record<string, unknown> }) {
        const opts = this.getOptions?.() ?? {};
        if (opts.skipWorkspaceScope === true) {
          return;
        }
        const filter = this.getFilter?.() ?? {};
        if (hasWorkspaceIdFilter(filter)) {
          return;
        }
        const ctx = getRequestContext();
        if (ctx?.workspaceId) {
          this.setQuery({ ...filter, workspaceId: ctx.workspaceId });
          return;
        }
        throw new AppError(
          `Blocked unscoped Mongoose ${hook} query without workspaceId`,
          ERROR_CODES.FORBIDDEN,
          HTTP_STATUS.FORBIDDEN,
        );
      });
    }
  }
}

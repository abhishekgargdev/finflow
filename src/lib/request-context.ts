import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac } from 'node:crypto';
import { getEnv } from '@/config/env';
import type { WorkspaceRole } from '@/constants/tenancy';
import { UnauthorizedError } from '@/lib/errors';

export interface RequestAuditContext {
  requestId: string;
  ipHash: string;
  userAgent: string;
  userId?: string;
  workspaceId?: string;
  role?: WorkspaceRole;
}

export interface WorkspaceRequestContext {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  requestId: string;
  ipHash: string;
  userAgent: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestAuditContext>();

/**
 * Produces a keyed, irreversible HMAC-SHA256 digest of a client IP address so
 * audit logs can correlate suspicious activity without storing raw PII.
 */
export function hashIpAddress(rawIp: string | null | undefined): string {
  const normalized = (rawIp ?? '').trim().toLowerCase();
  if (!normalized || normalized === 'unknown') {
    return 'unknown';
  }
  const secret = getEnv().AUTH_SECRET || 'finflow-audit-ip-salt';
  return createHmac('sha256', secret).update(normalized).digest('hex').slice(0, 32);
}

/**
 * Truncates and normalizes a User-Agent header for safe audit storage.
 */
export function sanitizeUserAgent(rawUa: string | null | undefined): string {
  const cleaned = (rawUa ?? '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return 'unknown';
  return cleaned.slice(0, 240);
}

/**
 * Runs an async operation inside a per-request context so domain services
 * and repositories can access userId, workspaceId, role, and audit metadata.
 */
export function runWithRequestContext<T>(
  ctx: RequestAuditContext,
  fn: () => Promise<T>,
): Promise<T> {
  return requestContextStorage.run(ctx, fn);
}

/**
 * Returns the active request context (including { userId, workspaceId, role } when authenticated).
 */
export function getRequestContext(): RequestAuditContext | null {
  return requestContextStorage.getStore() ?? null;
}

/**
 * Returns guaranteed tenant context { userId, workspaceId, role } or throws UnauthorizedError.
 */
export function requireWorkspaceContext(): WorkspaceRequestContext {
  const ctx = getRequestContext();
  if (!ctx?.userId || !ctx.workspaceId || !ctx.role) {
    throw new UnauthorizedError('Active workspace context is required');
  }
  return {
    userId: ctx.userId,
    workspaceId: ctx.workspaceId,
    role: ctx.role,
    requestId: ctx.requestId,
    ipHash: ctx.ipHash,
    userAgent: ctx.userAgent,
  };
}

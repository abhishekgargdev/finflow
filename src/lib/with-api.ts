import mongoose from 'mongoose';
import type { NextRequest, NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import type { UserRole } from '@/constants/admin';
import { APP_CONFIG } from '@/constants/app';
import type { RateLimitPresetName } from '@/constants/cache';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import type { RbacAction, RbacResource, WorkspaceRole } from '@/constants/tenancy';
import { apiError } from '@/lib/api-response';
import { getSessionFromRequest, verifyMutationOrigin } from '@/lib/auth';
import { AppError, RateLimitError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { captureServerException } from '@/lib/error-reporting';
import {
  assertIdempotencyMatchOrReplay,
  buildIdempotencyScopeKey,
  computeIdempotencyRequestHash,
  extractIdempotencyKey,
  getStoredIdempotencyRecord,
  isMutatingMethod,
  saveIdempotencyRecord,
} from '@/lib/idempotency';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rate-limit';
import { assertCan, requireRole as assertRequiredRole } from '@/lib/rbac';
import {
  hashIpAddress,
  runWithRequestContext,
  sanitizeUserAgent,
} from '@/lib/request-context';
import { hasUnsafeMongoOperatorKey } from '@/lib/sanitize';
import { workspaceService } from '@/modules/workspaces/service';
import type { SessionUser } from '@/types/api';

export interface ApiContext<TBody = unknown, TQuery = unknown, TParams = Record<string, string>> {
  requestId: string;
  user: SessionUser | null;
  workspaceId?: string;
  workspaceRole?: WorkspaceRole;
  body: TBody;
  query: TQuery;
  params: TParams;
  startedAt: number;
}

export interface ApiPermissionRequirement {
  action: RbacAction;
  resource: RbacResource;
}

export interface WithApiOptions<
  TBody = unknown,
  TQuery = unknown,
  TParams = Record<string, string>,
> {
  requireAuth?: boolean;
  requireRole?: UserRole;
  permission?: ApiPermissionRequirement;
  verifyOrigin?: boolean;
  rateLimit?: RateLimitPresetName | false;
  idempotent?: boolean;
  bodySchema?: ZodType<TBody>;
  querySchema?: ZodType<TQuery>;
  paramsSchema?: ZodType<TParams>;
}

type RouteContext<TParams = Record<string, string>> = {
  params: Promise<TParams>;
};

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  return forwarded || realIp || 'unknown';
}

function getClientIdentifier(req: NextRequest, userId?: string): string {
  if (userId) return `user:${userId}`;
  return `ip:${extractClientIp(req)}`;
}

function hasAuthCookies(req: NextRequest): boolean {
  return Boolean(
    req.cookies.get(APP_CONFIG.SESSION_COOKIE_NAME)?.value ||
      req.cookies.get(APP_CONFIG.REFRESH_COOKIE_NAME)?.value,
  );
}

function canResolveWorkspaceFromDb(): boolean {
  return (
    mongoose.connection.readyState === mongoose.ConnectionStates.connected ||
    Boolean(process.env.MONGODB_URI?.trim())
  );
}

/**
 * Shared route-handler wrapper enforcing authentication, workspace tenancy resolution,
 * RBAC permission checks, CSRF origin verification, sliding-window rate limits,
 * idempotency replay, NoSQL operator rejection, Zod validation, and uniform error mapping.
 */
export function withApi<TBody = unknown, TQuery = unknown, TParams = Record<string, string>>(
  handler: (
    req: NextRequest,
    ctx: ApiContext<TBody, TQuery, TParams>,
  ) => Promise<NextResponse>,
  options: WithApiOptions<TBody, TQuery, TParams> = {},
) {
  return async (
    req: NextRequest,
    routeContext?: RouteContext<TParams>,
  ): Promise<NextResponse> => {
    const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
    const startedAt = Date.now();
    const responseHeaders = new Headers({ 'X-Request-Id': requestId });

    try {
      const requireAuth = options.requireAuth ?? true;
      const shouldVerifyOrigin = options.verifyOrigin ?? (requireAuth || hasAuthCookies(req));
      const user = await getSessionFromRequest(req);

      if (requireAuth && !user) {
        throw new UnauthorizedError();
      }

      if (options.requireRole) {
        assertRequiredRole(user, options.requireRole);
      }

      if (shouldVerifyOrigin && !verifyMutationOrigin(req)) {
        throw new AppError(
          'Cross-origin mutation rejected',
          ERROR_CODES.CSRF_REJECTED,
          HTTP_STATUS.FORBIDDEN,
        );
      }

      let workspaceId = user?.workspaceId;
      let workspaceRole = user?.workspaceRole;

      if (user && (!workspaceId || !workspaceRole) && canResolveWorkspaceFromDb()) {
        const activeWorkspace = await workspaceService.resolveActiveWorkspaceForUser(
          user.id,
          workspaceId,
        );
        workspaceId = activeWorkspace.workspaceId;
        workspaceRole = activeWorkspace.role;
      }

      if (options.permission) {
        assertCan(workspaceRole, options.permission.action, options.permission.resource);
      }

      const preset = options.rateLimit === undefined ? 'API_NORMAL' : options.rateLimit;
      if (preset) {
        const identifier = getClientIdentifier(req, user?.id);
        const limitResult = await checkRateLimit(preset, identifier);
        responseHeaders.set('X-RateLimit-Limit', String(limitResult.limit));
        responseHeaders.set('X-RateLimit-Remaining', String(limitResult.remaining));
        responseHeaders.set('X-RateLimit-Reset', String(limitResult.resetAt));

        if (!limitResult.allowed) {
          responseHeaders.set('Retry-After', String(limitResult.retryAfterSeconds));
          throw new RateLimitError(limitResult.retryAfterSeconds);
        }
      }

      let parsedBody = undefined as TBody;
      if (options.bodySchema) {
        let rawBody: unknown;
        try {
          rawBody = await req.json();
        } catch {
          throw new ValidationError('Request body must be valid JSON');
        }
        if (hasUnsafeMongoOperatorKey(rawBody)) {
          throw new ValidationError('Request payload contains disallowed key names');
        }
        parsedBody = options.bodySchema.parse(rawBody);
      }

      let parsedQuery = undefined as TQuery;
      if (options.querySchema) {
        const queryObj: Record<string, string> = {};
        req.nextUrl.searchParams.forEach((value, key) => {
          queryObj[key] = value;
        });
        parsedQuery = options.querySchema.parse(queryObj);
      }

      const rawParams = (routeContext?.params ? await routeContext.params : {}) as Record<
        string,
        unknown
      >;
      const resolvedParams = (
        options.paramsSchema ? options.paramsSchema.parse(rawParams) : rawParams
      ) as TParams;

      const idempotencyKey =
        options.idempotent && isMutatingMethod(req.method) ? extractIdempotencyKey(req) : null;
      const idempotencyScope = idempotencyKey
        ? buildIdempotencyScopeKey(user?.id, req.method, req.nextUrl.pathname)
        : null;
      const requestHash = idempotencyKey
        ? computeIdempotencyRequestHash(req.method, req.nextUrl.pathname, parsedBody)
        : null;

      if (idempotencyKey && idempotencyScope && requestHash) {
        const existingRecord = await getStoredIdempotencyRecord(idempotencyScope, idempotencyKey);
        if (existingRecord) {
          const replayResponse = assertIdempotencyMatchOrReplay(existingRecord, requestHash);
          responseHeaders.forEach((value, key) => {
            replayResponse.headers.set(key, value);
          });
          return replayResponse;
        }
      }

      const auditContext = {
        requestId,
        ipHash: hashIpAddress(extractClientIp(req)),
        userAgent: sanitizeUserAgent(req.headers.get('user-agent')),
        ...(user ? { userId: user.id } : {}),
        ...(workspaceId ? { workspaceId } : {}),
        ...(workspaceRole ? { role: workspaceRole } : {}),
      };

      const response = await runWithRequestContext(auditContext, () =>
        handler(req, {
          requestId,
          user: user
            ? {
                ...user,
                ...(workspaceId ? { workspaceId } : {}),
                ...(workspaceRole ? { workspaceRole } : {}),
              }
            : null,
          ...(workspaceId ? { workspaceId } : {}),
          ...(workspaceRole ? { workspaceRole } : {}),
          body: parsedBody,
          query: parsedQuery,
          params: resolvedParams,
          startedAt,
        }),
      );

      if (
        idempotencyKey &&
        idempotencyScope &&
        requestHash &&
        response.status >= 200 &&
        response.status < 300
      ) {
        const contentType = response.headers.get('content-type') ?? 'application/json';
        if (contentType.includes('application/json')) {
          try {
            const payload = await response.clone().json();
            await saveIdempotencyRecord(idempotencyScope, idempotencyKey, {
              requestHash,
              status: response.status,
              body: payload,
              contentType,
              createdAt: new Date().toISOString(),
            });
          } catch {
            // Non-JSON or empty response body skips idempotency snapshot
          }
        }
      }

      if (req.nextUrl.pathname.startsWith('/api/auth/')) {
        responseHeaders.set('Cache-Control', 'no-store');
      }

      responseHeaders.forEach((value, key) => {
        response.headers.set(key, value);
      });

      return response;
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      logger.error('API route error', {
        requestId,
        method: req.method,
        path: req.nextUrl.pathname,
        durationMs,
        error,
      });
      const isServerFault = !(error instanceof AppError) || error.statusCode >= 500;
      if (isServerFault) {
        void captureServerException(error, {
          requestId,
          route: req.nextUrl.pathname,
          method: req.method,
          statusCode: error instanceof AppError ? error.statusCode : 500,
        });
      }
      responseHeaders.set('Cache-Control', 'no-store');
      return apiError(error, { requestId, durationMs, headers: responseHeaders });
    }
  };
}

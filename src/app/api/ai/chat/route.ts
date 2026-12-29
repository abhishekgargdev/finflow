import mongoose from 'mongoose';
import type { NextRequest } from 'next/server';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { apiError } from '@/lib/api-response';
import { getSessionFromRequest, verifyMutationOrigin } from '@/lib/auth';
import { AppError, RateLimitError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rate-limit';
import { hashIpAddress, runWithRequestContext, sanitizeUserAgent } from '@/lib/request-context';
import { chatRequestSchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';
import { workspaceService } from '@/modules/workspaces/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  return forwarded || realIp || 'unknown';
}

function canResolveWorkspaceFromDb(): boolean {
  return (
    mongoose.connection.readyState === mongoose.ConnectionStates.connected ||
    Boolean(process.env.MONGODB_URI?.trim())
  );
}

/**
 * POST /api/ai/chat
 * Streams FinFlow AI Advisor answers over Server-Sent Events (SSE) with 3-section
 * WHAT / WHY / WHERE formatting and persistent conversation history.
 */
export async function POST(req: NextRequest): Promise<Response> {
  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const startedAt = Date.now();
  const headers = new Headers({ 'X-Request-Id': requestId });

  try {
    const user = await getSessionFromRequest(req);
    if (!user) {
      throw new UnauthorizedError();
    }

    if (!verifyMutationOrigin(req)) {
      throw new AppError(
        'Cross-origin mutation rejected',
        ERROR_CODES.CSRF_REJECTED,
        HTTP_STATUS.FORBIDDEN,
      );
    }

    let workspaceId = user.workspaceId;
    let workspaceRole = user.workspaceRole;
    if ((!workspaceId || !workspaceRole) && canResolveWorkspaceFromDb()) {
      const activeWorkspace = await workspaceService.resolveActiveWorkspaceForUser(
        user.id,
        workspaceId,
      );
      workspaceId = activeWorkspace.workspaceId;
      workspaceRole = activeWorkspace.role;
    }

    const limit = await checkRateLimit('AI_STRICT', `user:${user.id}`);
    headers.set('X-RateLimit-Limit', String(limit.limit));
    headers.set('X-RateLimit-Remaining', String(limit.remaining));
    headers.set('X-RateLimit-Reset', String(limit.resetAt));
    if (!limit.allowed) {
      headers.set('Retry-After', String(limit.retryAfterSeconds));
      throw new RateLimitError(limit.retryAfterSeconds);
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      throw new ValidationError('Request body must be valid JSON');
    }

    const parsed = chatRequestSchema.parse(rawBody);
    const encoder = new TextEncoder();
    const auditContext = {
      requestId,
      ipHash: hashIpAddress(extractClientIp(req)),
      userAgent: sanitizeUserAgent(req.headers.get('user-agent')),
      userId: user.id,
      ...(workspaceId ? { workspaceId } : {}),
      ...(workspaceRole ? { role: workspaceRole } : {}),
    };

    let closed = false;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const writeEvent = (event: string, data: unknown) => {
          if (closed || req.signal.aborted) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          } catch {
            closed = true;
          }
        };

        try {
          // Keep AsyncLocalStorage workspace context active across the full SSE stream
          await runWithRequestContext(auditContext, async () => {
            for await (const item of advisorService.streamChat(user.id, parsed)) {
              if (closed || req.signal.aborted) break;
              writeEvent(item.event, item.data);
            }
          });
        } catch (error) {
          logger.error('AI chat SSE stream error', { requestId, error });
          const message =
            error instanceof AppError
              ? error.message
              : 'Could not generate an AI response right now. Please try again.';
          writeEvent('error', { message });
        } finally {
          if (!closed) {
            closed = true;
            try {
              controller.close();
            } catch {
              // Stream may already be cancelled by client
            }
          }
        }
      },
      cancel() {
        closed = true;
      },
    });

    headers.set('Content-Type', 'text/event-stream; charset=utf-8');
    headers.set('Cache-Control', 'no-cache, no-transform');
    headers.set('Connection', 'keep-alive');
    headers.set('X-Accel-Buffering', 'no');

    return new Response(stream, { status: 200, headers });
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    logger.error('AI chat preflight error', { requestId, durationMs, error });
    return apiError(error, { requestId, durationMs, headers });
  }
}

import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { AppError, UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { digestCronQuerySchema } from '@/modules/notifications/schema';
import { notificationService } from '@/modules/notifications/service';

function verifyCronSecret(req: NextRequest): void {
  const { CRON_SECRET } = getEnv();
  if (!CRON_SECRET) {
    throw new AppError(
      'CRON_SECRET is not configured on this server',
      ERROR_CODES.SERVICE_UNAVAILABLE,
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }
  const authHeader = req.headers.get('authorization') ?? '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const expectedBuf = Buffer.from(CRON_SECRET);
  const providedBuf = Buffer.from(provided);
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new UnauthorizedError('Invalid cron authorization token');
  }
}

async function handleDigestCron(
  req: NextRequest,
  requestId: string,
  mode: 'daily' | 'weekly' | 'auto',
) {
  verifyCronSecret(req);
  const summary = await notificationService.runDigestCron(mode);
  return apiSuccess(summary, { requestId });
}

export const GET = withApi(
  async (req, ctx) => handleDigestCron(req, ctx.requestId, ctx.query.mode),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: false,
    querySchema: digestCronQuerySchema,
  },
);

export const POST = withApi(
  async (req, ctx) => handleDigestCron(req, ctx.requestId, ctx.query.mode),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: false,
    querySchema: digestCronQuerySchema,
  },
);

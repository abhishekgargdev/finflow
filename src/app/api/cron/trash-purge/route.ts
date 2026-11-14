import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { trashService } from '@/modules/trash/service';

function verifyCronAuthorization(req: NextRequest): void {
  const secret = getEnv().CRON_SECRET;
  const authHeader = req.headers.get('authorization') ?? '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!secret || !provided) {
    throw new UnauthorizedError('Invalid cron authorization');
  }

  const expectedBuf = Buffer.from(secret);
  const providedBuf = Buffer.from(provided);
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new UnauthorizedError('Invalid cron authorization');
  }
}

async function handleCron(req: NextRequest, requestId: string, startedAt: number) {
  verifyCronAuthorization(req);
  const result = await trashService.purgeExpiredItems();
  return apiSuccess(result, {
    requestId,
    durationMs: Date.now() - startedAt,
  });
}

export const GET = withApi(
  async (req, { requestId, startedAt }) => handleCron(req, requestId, startedAt),
  { requireAuth: false, verifyOrigin: false, rateLimit: false },
);

export const POST = withApi(
  async (req, { requestId, startedAt }) => handleCron(req, requestId, startedAt),
  { requireAuth: false, verifyOrigin: false, rateLimit: false },
);

import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

function verifyCronSecret(req: NextRequest): void {
  const expected = getEnv().CRON_SECRET;
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!expected || !token) {
    throw new UnauthorizedError('Invalid cron authorization');
  }

  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new UnauthorizedError('Invalid cron authorization');
  }
}

const handleRetention = withApi(
  async (req, { requestId, startedAt }) => {
    verifyCronSecret(req);
    const data = await privacyService.runDataRetentionPurge();
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: false,
  },
);

export const GET = handleRetention;
export const POST = handleRetention;

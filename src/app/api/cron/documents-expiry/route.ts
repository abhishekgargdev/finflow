import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { AppError, UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { documentService } from '@/modules/documents/server';

function verifyCronSecret(req: NextRequest): void {
  const configuredSecret = getEnv().CRON_SECRET;
  if (!configuredSecret) {
    throw new AppError(
      'Document expiry reminder cron is not configured (CRON_SECRET missing)',
      ERROR_CODES.SERVICE_UNAVAILABLE,
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const expected = `Bearer ${configuredSecret}`;
  const providedBuf = Buffer.from(authHeader, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new UnauthorizedError('Invalid cron authorization token');
  }
}

async function handleExpiryRemindersCron(
  req: NextRequest,
  requestId: string,
  startedAt: number,
) {
  verifyCronSecret(req);
  const result = await documentService.runExpiryRemindersCron();
  return apiSuccess(
    {
      ...result,
      ranAt: new Date().toISOString(),
    },
    {
      requestId,
      durationMs: Date.now() - startedAt,
    },
  );
}

export const GET = withApi(
  async (req, ctx) => handleExpiryRemindersCron(req, ctx.requestId, ctx.startedAt),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
  },
);

export const POST = withApi(
  async (req, ctx) => handleExpiryRemindersCron(req, ctx.requestId, ctx.startedAt),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
  },
);

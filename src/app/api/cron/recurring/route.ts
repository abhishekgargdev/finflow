import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { AppError, UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { expenseService } from '@/modules/expenses/service';
import { incomeService } from '@/modules/income/service';

function verifyCronSecret(req: NextRequest): void {
  const configuredSecret = getEnv().CRON_SECRET;
  if (!configuredSecret) {
    throw new AppError(
      'Recurring cron endpoint is not configured (CRON_SECRET missing)',
      ERROR_CODES.SERVICE_UNAVAILABLE,
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const expected = `Bearer ${configuredSecret}`;
  const providedBuffer = Buffer.from(authHeader, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  if (
    providedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    throw new UnauthorizedError('Invalid cron authorization token');
  }
}

async function handleRecurringCron(req: NextRequest, requestId: string, startedAt: number) {
  verifyCronSecret(req);
  const now = new Date();
  const [income, expenses] = await Promise.all([
    incomeService.processRecurringCron(now),
    expenseService.processRecurringCron(now),
  ]);
  return apiSuccess(
    {
      income,
      expenses,
      evaluatedAt: now.toISOString(),
    },
    {
      requestId,
      durationMs: Date.now() - startedAt,
    },
  );
}

/**
 * Vercel Cron invokes GET with `Authorization: Bearer <CRON_SECRET>`.
 */
export const GET = withApi(
  async (req, ctx) => handleRecurringCron(req, ctx.requestId, ctx.startedAt),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
  },
);

export const POST = withApi(
  async (req, ctx) => handleRecurringCron(req, ctx.requestId, ctx.startedAt),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
  },
);

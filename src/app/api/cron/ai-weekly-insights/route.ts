import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { AppError, UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { advisorService } from '@/modules/advisor/service';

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

async function handleCron(req: NextRequest, requestId: string) {
  verifyCronSecret(req);
  const sendMonthlyParam = req.nextUrl.searchParams.get('sendMonthlyReport');
  const sendMonthlyReport =
    sendMonthlyParam === 'true' ? true : sendMonthlyParam === 'false' ? false : undefined;

  const summary = await advisorService.runWeeklyInsightsCron({ sendMonthlyReport });
  return apiSuccess(summary, { requestId });
}

export const GET = withApi(
  async (req, ctx) => handleCron(req, ctx.requestId),
  { requireAuth: false, verifyOrigin: false, rateLimit: false },
);

export const POST = withApi(
  async (req, ctx) => handleCron(req, ctx.requestId),
  { requireAuth: false, verifyOrigin: false, rateLimit: false },
);

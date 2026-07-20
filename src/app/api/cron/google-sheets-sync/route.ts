import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { AppError, UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { googleSheetsService } from '@/modules/google-sheets/service';

function verifyCronSecret(req: NextRequest): void {
  const configuredSecret = getEnv().CRON_SECRET;
  if (!configuredSecret) {
    throw new AppError(
      'Google Sheets cron sync endpoint is not configured (CRON_SECRET missing)',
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

async function handleGoogleSheetsCron(req: NextRequest, requestId: string, startedAt: number) {
  verifyCronSecret(req);
  const result = await googleSheetsService.runDailyCronSync();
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

/**
 * Daily Vercel Cron endpoint that syncs FinFlow Data to Google Sheets for all users
 * who enabled automatic daily sync with an offline OAuth refresh token.
 */
export const GET = withApi(
  async (req, ctx) => handleGoogleSheetsCron(req, ctx.requestId, ctx.startedAt),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
  },
);

export const POST = withApi(
  async (req, ctx) => handleGoogleSheetsCron(req, ctx.requestId, ctx.startedAt),
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { googleSheetsService } from '@/modules/google-sheets/service';

/**
 * POST /api/google/disconnect
 * Revokes any stored Google refresh token and clears FinFlow's Google Sheets connection.
 */
export const POST = withApi(
  async (_req, ctx) => {
    const status = await googleSheetsService.disconnect(ctx.user!.id);
    return apiSuccess(status, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

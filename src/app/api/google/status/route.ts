import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateGoogleSettingsSchema } from '@/modules/google-sheets/schema';
import { googleSheetsService } from '@/modules/google-sheets/service';

/**
 * GET /api/google/status
 * Returns Google Sheets connection state, spreadsheet link, last sync metadata, and sync options.
 */
export const GET = withApi(
  async (_req, ctx) => {
    const status = await googleSheetsService.getStatus(ctx.user!.id);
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

/**
 * PATCH /api/google/status
 * Updates which modules sync to Google Sheets and the automatic daily cron sync preference.
 */
export const PATCH = withApi(
  async (_req, ctx) => {
    const updated = await googleSheetsService.updatePreferences(ctx.user!.id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
    bodySchema: updateGoogleSettingsSchema,
  },
);

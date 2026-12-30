import { GOOGLE_SHEETS_CONFIG } from '@/constants/google-sheets';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { syncGoogleSheetsSchema } from '@/modules/google-sheets/schema';
import { googleSheetsService } from '@/modules/google-sheets/service';

/**
 * POST /api/google/sync
 * Syncs selected FinFlow modules into the user's single 'FinFlow Data' Google Sheet
 * (clear + 5,000-row chunked batch update + formatting + Summary formulas & chart).
 */
export const POST = withApi(
  async (req, ctx) => {
    const workspaceToken = req.headers.get(GOOGLE_SHEETS_CONFIG.GOOGLE_ACCESS_TOKEN_HEADER);
    const result = await googleSheetsService.syncNow(ctx.user!.id, {
      modules: ctx.body.modules,
      workspaceCurrency: ctx.user!.currency,
      userEmail: ctx.user!.email,
      googleAccessToken: workspaceToken,
      reconcileBalances: ctx.body.reconcileBalances,
      confirmedAccountBalances: ctx.body.confirmedAccountBalances,
      trigger: 'manual',
    });

    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
    bodySchema: syncGoogleSheetsSchema,
  },
);

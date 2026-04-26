import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateDashboardPreferencesSchema } from '@/modules/dashboard/schema';
import { dashboardService } from '@/modules/dashboard/service';

export const PATCH = withApi(
  async (_req, ctx) => {
    const updated = await dashboardService.updatePreferences(ctx.user!.id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateDashboardPreferencesSchema,
  },
);

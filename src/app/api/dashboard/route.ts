import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardQuerySchema } from '@/modules/dashboard/schema';
import { dashboardService } from '@/modules/dashboard/service';

export const GET = withApi(
  async (_req, ctx) => {
    const overview = await dashboardService.getOverview(ctx.user!.id, ctx.query);
    return apiSuccess(overview, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: dashboardQuerySchema,
  },
);

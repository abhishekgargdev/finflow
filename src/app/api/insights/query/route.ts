import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { executeQuerySchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const POST = withApi(
  async (_req, { user, body, requestId, startedAt }) => {
    if (body.drillDown) {
      const data = await insightsService.executeDrillDown(user!.id, body);
      return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
    }
    const data = await insightsService.executeQuery(user!.id, body);
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    bodySchema: executeQuerySchema,
    rateLimit: 'INSIGHTS_QUERY',
  },
);

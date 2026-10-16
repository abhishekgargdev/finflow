import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { billsInsightsQuerySchema } from '@/modules/bills/schema';
import { billsService } from '@/modules/bills/service';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await billsService.getInsights(user!.id, query.includeAi);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
    querySchema: billsInsightsQuerySchema,
  },
);

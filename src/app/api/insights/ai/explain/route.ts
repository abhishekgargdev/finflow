import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { aiExplainChartSchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const data = await insightsService.explainChartData(user!.id, body);
    return apiSuccess(data, { requestId });
  },
  {
    bodySchema: aiExplainChartSchema,
    rateLimit: 'AI_STRICT',
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { aiGenerateChartSchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const data = await insightsService.generateChartFromPrompt(user!.id, body.prompt);
    return apiSuccess(data, { requestId });
  },
  {
    bodySchema: aiGenerateChartSchema,
    rateLimit: 'AI_STRICT',
  },
);

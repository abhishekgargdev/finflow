import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { generateInsightsSchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await advisorService.generateInsights(ctx.user!.id, ctx.body);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
    bodySchema: generateInsightsSchema,
  },
);

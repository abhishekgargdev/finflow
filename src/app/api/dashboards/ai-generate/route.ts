import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  aiDashboardGenerateSchema,
  generateAiDashboardLayout,
} from '@/modules/insights/ai-dashboard-builder';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await generateAiDashboardLayout(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
    bodySchema: aiDashboardGenerateSchema,
  },
);

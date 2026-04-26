import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardAdvisorQuestionSchema } from '@/modules/dashboard/schema';
import { dashboardService } from '@/modules/dashboard/service';

export const POST = withApi(
  async (_req, ctx) => {
    const reply = await dashboardService.askAdvisor(ctx.user!.id, ctx.body);
    return apiSuccess(reply, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
    bodySchema: dashboardAdvisorQuestionSchema,
  },
);

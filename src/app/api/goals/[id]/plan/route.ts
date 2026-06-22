import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { advisorService } from '@/modules/advisor/service';

export const POST = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = ctx.params.id;
    if (!id || !/^[a-fA-F0-9]{24}$/.test(id)) {
      throw new ValidationError('Invalid goal ID');
    }
    const goalWithPlan = await advisorService.generateGoalPlan(ctx.user!.id, id);
    return apiSuccess(goalWithPlan, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
  },
);

import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createGoalSchema, goalListQuerySchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await advisorService.listGoals(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      pagination: result.pagination,
    });
  },
  {
    requireAuth: true,
    querySchema: goalListQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const created = await advisorService.createGoal(ctx.user!.id, ctx.body);
    return apiCreated(created, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: createGoalSchema,
  },
);

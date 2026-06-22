import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { updateGoalSchema, type UpdateGoalInput } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

function assertGoalId(id: string | undefined): string {
  if (!id || !/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new ValidationError('Invalid goal ID');
  }
  return id;
}

export const GET = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = assertGoalId(ctx.params.id);
    const goal = await advisorService.getGoalById(ctx.user!.id, id);
    return apiSuccess(goal, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const PATCH = withApi<UpdateGoalInput, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = assertGoalId(ctx.params.id);
    const updated = await advisorService.updateGoal(ctx.user!.id, id, ctx.body);
    return apiSuccess(updated, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateGoalSchema,
  },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = assertGoalId(ctx.params.id);
    await advisorService.deleteGoal(ctx.user!.id, id);
    return apiSuccess({ deleted: true, id }, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateGroupExpenseSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const PATCH = withApi<
  ReturnType<typeof updateGroupExpenseSchema.parse>,
  unknown,
  { id: string; expenseId: string }
>(
  async (_req, ctx) => {
    const updated = await groupsService.updateExpense(
      ctx.user!,
      ctx.params.id,
      ctx.params.expenseId,
      ctx.body,
    );
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: updateGroupExpenseSchema },
);

export const DELETE = withApi<unknown, unknown, { id: string; expenseId: string }>(
  async (_req, ctx) => {
    const result = await groupsService.deleteExpense(
      ctx.user!,
      ctx.params.id,
      ctx.params.expenseId,
    );
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
);

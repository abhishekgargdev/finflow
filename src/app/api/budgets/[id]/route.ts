import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { updateBudgetSchema } from '@/modules/expenses/schema';
import { budgetService } from '@/modules/expenses/service';

function requireBudgetId(raw: string | undefined): string {
  const id = raw?.trim();
  if (!id || id.length > 64) {
    throw new ValidationError('Invalid budget identifier');
  }
  return id;
}

export const PATCH = withApi(
  async (_req, ctx) => {
    const id = requireBudgetId(ctx.params.id);
    const updated = await budgetService.update(ctx.user!.id, id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateBudgetSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const id = requireBudgetId(ctx.params.id);
    const removed = await budgetService.remove(ctx.user!.id, id);
    return apiSuccess(removed, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { updateExpenseSchema } from '@/modules/expenses/schema';
import { expenseService } from '@/modules/expenses/service';

function requireExpenseId(raw: string | undefined): string {
  const id = raw?.trim();
  if (!id || id.length > 64) {
    throw new ValidationError('Invalid expense identifier');
  }
  return id;
}

export const GET = withApi(
  async (_req, ctx) => {
    const id = requireExpenseId(ctx.params.id);
    const expense = await expenseService.getById(ctx.user!.id, id);
    return apiSuccess(expense, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    const id = requireExpenseId(ctx.params.id);
    const updated = await expenseService.update(ctx.user!.id, id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateExpenseSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const id = requireExpenseId(ctx.params.id);
    const removed = await expenseService.remove(ctx.user!.id, id);
    return apiSuccess(removed, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createExpenseSchema,
  listExpensesQuerySchema,
} from '@/modules/expenses/schema';
import { expenseService } from '@/modules/expenses/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await expenseService.list(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  {
    requireAuth: true,
    querySchema: listExpensesQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const created = await expenseService.create(ctx.user!.id, ctx.body);
    return apiCreated(created, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: createExpenseSchema,
  },
);

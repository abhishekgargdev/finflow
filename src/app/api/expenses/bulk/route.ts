import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { bulkExpensesSchema } from '@/modules/expenses/schema';
import { expenseService } from '@/modules/expenses/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await expenseService.bulkAction(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: bulkExpensesSchema,
  },
);

import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createGroupExpenseSchema,
  listGroupExpensesQuerySchema,
} from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const GET = withApi<
  unknown,
  ReturnType<typeof listGroupExpensesQuerySchema.parse>,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await groupsService.listExpenses(ctx.user!, ctx.params.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  { querySchema: listGroupExpensesQuerySchema },
);

export const POST = withApi<
  ReturnType<typeof createGroupExpenseSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const expense = await groupsService.createExpense(ctx.user!, ctx.params.id, ctx.body);
    return apiSuccess(expense, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: createGroupExpenseSchema },
);

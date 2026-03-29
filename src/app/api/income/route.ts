import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createIncomeSchema, listIncomeQuerySchema } from '@/modules/income/schema';
import { incomeService } from '@/modules/income/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await incomeService.listIncome(ctx.user!.id, ctx.query);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  {
    requireAuth: true,
    querySchema: listIncomeQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const created = await incomeService.createIncome(ctx.user!.id, ctx.body);
    return apiCreated(created, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: createIncomeSchema,
  },
);

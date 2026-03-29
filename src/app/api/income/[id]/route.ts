import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { incomeObjectIdSchema, updateIncomeSchema } from '@/modules/income/schema';
import { incomeService } from '@/modules/income/service';

export const GET = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = incomeObjectIdSchema.parse(ctx.params.id);
    const record = await incomeService.getIncomeById(ctx.user!.id, id);
    return apiSuccess(record, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

export const PATCH = withApi<ReturnType<typeof updateIncomeSchema.parse>, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = incomeObjectIdSchema.parse(ctx.params.id);
    const updated = await incomeService.updateIncome(ctx.user!.id, id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateIncomeSchema,
  },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = incomeObjectIdSchema.parse(ctx.params.id);
    const result = await incomeService.deleteIncome(ctx.user!.id, id);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

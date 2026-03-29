import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { bulkIncomeSchema } from '@/modules/income/schema';
import { incomeService } from '@/modules/income/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await incomeService.bulkAction(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: bulkIncomeSchema,
  },
);

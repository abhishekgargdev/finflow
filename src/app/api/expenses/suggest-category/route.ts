import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { suggestCategoryQuerySchema } from '@/modules/expenses/schema';
import { expenseService } from '@/modules/expenses/service';

export const GET = withApi(
  async (_req, ctx) => {
    const suggestion = await expenseService.suggestCategoryForMerchant(
      ctx.user!.id,
      ctx.query.merchant,
    );
    return apiSuccess(suggestion, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: suggestCategoryQuerySchema,
  },
);

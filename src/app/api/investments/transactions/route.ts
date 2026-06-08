import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createInvestmentTransactionSchema,
  listTransactionsQuerySchema,
} from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

export const GET = withApi<unknown, ReturnType<typeof listTransactionsQuerySchema.parse>>(
  async (_req, ctx) => {
    const result = await investmentsService.listTransactions(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  { querySchema: listTransactionsQuerySchema },
);

export const POST = withApi<ReturnType<typeof createInvestmentTransactionSchema.parse>>(
  async (_req, ctx) => {
    const result = await investmentsService.recordTransaction(ctx.user!.id, ctx.body);
    return apiCreated(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: createInvestmentTransactionSchema },
);

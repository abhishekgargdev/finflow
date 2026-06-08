import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createHoldingSchema, listHoldingsQuerySchema } from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

export const GET = withApi<unknown, ReturnType<typeof listHoldingsQuerySchema.parse>>(
  async (_req, ctx) => {
    const result = await investmentsService.listHoldings(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  { querySchema: listHoldingsQuerySchema },
);

export const POST = withApi<ReturnType<typeof createHoldingSchema.parse>>(
  async (_req, ctx) => {
    const created = await investmentsService.createHolding(ctx.user!.id, ctx.body);
    return apiCreated(created, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: createHoldingSchema },
);

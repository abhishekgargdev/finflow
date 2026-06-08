import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { watchlistAddSchema, watchlistRemoveSchema } from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

export const GET = withApi(async (_req, ctx) => {
  const items = await investmentsService.getWatchlist(ctx.user!.id);
  return apiSuccess(items, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

export const POST = withApi<ReturnType<typeof watchlistAddSchema.parse>>(
  async (_req, ctx) => {
    const items = await investmentsService.addToWatchlist(ctx.user!.id, ctx.body);
    return apiCreated(items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: watchlistAddSchema },
);

export const DELETE = withApi<unknown, ReturnType<typeof watchlistRemoveSchema.parse>>(
  async (_req, ctx) => {
    const items = await investmentsService.removeFromWatchlist(ctx.user!.id, ctx.query.symbol);
    return apiSuccess(items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { querySchema: watchlistRemoveSchema },
);

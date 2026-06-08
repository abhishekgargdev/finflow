import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { newsQuerySchema } from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

export const GET = withApi<unknown, ReturnType<typeof newsQuerySchema.parse>>(
  async (_req, ctx) => {
    const items = await investmentsService.getNews(ctx.user!.id, {
      symbol: ctx.query.symbol,
      limit: ctx.query.limit,
    });
    return apiSuccess(items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { querySchema: newsQuerySchema },
);

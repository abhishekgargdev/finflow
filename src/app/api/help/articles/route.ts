import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { listHelpArticlesQuerySchema } from '@/modules/support/schema';
import { supportService } from '@/modules/support/service';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await supportService.listArticles(ctx.user!.id, ctx.query);
    return apiSuccess(data, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: listHelpArticlesQuerySchema,
  },
);

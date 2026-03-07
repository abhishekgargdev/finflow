import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { categoryTreeQuerySchema } from '@/modules/categories/schema';
import { categoriesService } from '@/modules/categories/service';

export const GET = withApi(
  async (_req, ctx) => {
    const tree = await categoriesService.getCategoryTree(ctx.user!.id, ctx.query);
    return apiSuccess(tree, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: categoryTreeQuerySchema,
  },
);

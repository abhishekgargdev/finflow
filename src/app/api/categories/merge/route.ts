import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { mergeCategoriesSchema } from '@/modules/categories/schema';
import { categoriesService } from '@/modules/categories/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await categoriesService.mergeCategories(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: mergeCategoriesSchema,
  },
);

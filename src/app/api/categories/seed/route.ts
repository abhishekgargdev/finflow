import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { categoriesService } from '@/modules/categories/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await categoriesService.seedDefaults(ctx.user!.id);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

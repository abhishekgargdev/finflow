import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { objectIdSchema, updateTagSchema } from '@/modules/categories/schema';
import { categoriesService } from '@/modules/categories/service';

export const PATCH = withApi(
  async (_req, ctx) => {
    const tagId = objectIdSchema.parse(ctx.params.id);
    const updated = await categoriesService.updateTag(ctx.user!.id, tagId, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateTagSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const tagId = objectIdSchema.parse(ctx.params.id);
    const result = await categoriesService.deleteTag(ctx.user!.id, tagId);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  categoryTreeQuerySchema,
  deleteCategoryQuerySchema,
  objectIdSchema,
  updateCategorySchema,
} from '@/modules/categories/schema';
import { categoriesService } from '@/modules/categories/service';

export const GET = withApi(
  async (_req, ctx) => {
    const categoryId = objectIdSchema.parse(ctx.params.id);
    const category = await categoriesService.getCategoryById(
      ctx.user!.id,
      categoryId,
      ctx.query.month,
    );
    return apiSuccess(category, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: categoryTreeQuerySchema,
  },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    const categoryId = objectIdSchema.parse(ctx.params.id);
    const updated = await categoriesService.updateCategory(ctx.user!.id, categoryId, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateCategorySchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const categoryId = objectIdSchema.parse(ctx.params.id);
    const result = await categoriesService.deleteCategory(ctx.user!.id, categoryId, ctx.query);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: deleteCategoryQuerySchema,
  },
);

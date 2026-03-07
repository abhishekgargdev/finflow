import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createCategorySchema,
  listCategoriesQuerySchema,
} from '@/modules/categories/schema';
import { categoriesService } from '@/modules/categories/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await categoriesService.listCategories(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  {
    requireAuth: true,
    querySchema: listCategoriesQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const created = await categoriesService.createCategory(ctx.user!.id, ctx.body);
    return apiSuccess(created, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: createCategorySchema,
  },
);

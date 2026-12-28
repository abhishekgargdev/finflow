import type { CurrencyCode } from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { connectToDatabase } from '@/lib/mongoose';
import { withApi } from '@/lib/with-api';
import { CategoryModel } from '@/modules/categories/model';
import { aiReviewRequestSchema, runImportAiReview } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    await connectToDatabase();
    const userId = ctx.user!.id;
    const categories = await CategoryModel.find({ userId, deletedAt: null, isArchived: false })
      .select('name type')
      .lean()
      .exec();

    const result = await runImportAiReview({
      userId,
      targetType: ctx.body.targetType,
      rows: ctx.body.rows,
      mapping: ctx.body.mapping,
      existingCategories: categories.map((c) => ({ name: c.name, type: c.type })),
      defaultCurrency: ctx.user!.currency as CurrencyCode,
      useAi: ctx.body.useAi,
    });

    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: aiReviewRequestSchema,
  },
);

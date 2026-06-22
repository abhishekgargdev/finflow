import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightListQuerySchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await advisorService.listInsights(ctx.user!.id, ctx.query);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    querySchema: insightListQuerySchema,
  },
);

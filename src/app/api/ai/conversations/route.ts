import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { conversationListQuerySchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await advisorService.listConversations(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      pagination: result.pagination,
    });
  },
  {
    requireAuth: true,
    querySchema: conversationListQuerySchema,
  },
);

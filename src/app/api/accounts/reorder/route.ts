import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { reorderAccountsSchema } from '@/modules/accounts/schema';
import { accountsService } from '@/modules/accounts/service';

export const PATCH = withApi(
  async (_req, ctx) => {
    const result = await accountsService.reorderAccounts(ctx.user!.id, ctx.body.orderedIds);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: reorderAccountsSchema,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  accountObjectIdSchema,
  reconcileAccountSchema,
} from '@/modules/accounts/schema';
import { accountsService } from '@/modules/accounts/service';

export const POST = withApi(
  async (_req, ctx) => {
    const accountId = accountObjectIdSchema.parse(ctx.params.id);
    const result = await accountsService.reconcileAccount(ctx.user!.id, accountId, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: reconcileAccountSchema,
  },
);

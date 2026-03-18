import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { transferAccountsSchema } from '@/modules/accounts/schema';
import { accountsService } from '@/modules/accounts/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await accountsService.transferBetweenAccounts(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: transferAccountsSchema,
  },
);

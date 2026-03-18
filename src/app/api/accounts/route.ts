import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createAccountSchema,
  listAccountsQuerySchema,
} from '@/modules/accounts/schema';
import { accountsService } from '@/modules/accounts/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await accountsService.listAccounts(ctx.user!.id, ctx.query);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: listAccountsQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const created = await accountsService.createAccount(ctx.user!.id, ctx.body);
    return apiSuccess(created, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: createAccountSchema,
  },
);

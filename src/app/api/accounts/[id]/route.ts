import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  accountObjectIdSchema,
  deleteAccountQuerySchema,
  updateAccountSchema,
} from '@/modules/accounts/schema';
import { accountsService } from '@/modules/accounts/service';

export const GET = withApi(
  async (_req, ctx) => {
    const accountId = accountObjectIdSchema.parse(ctx.params.id);
    const detail = await accountsService.getAccountDetail(ctx.user!.id, accountId);
    return apiSuccess(detail, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    const accountId = accountObjectIdSchema.parse(ctx.params.id);
    const updated = await accountsService.updateAccount(ctx.user!.id, accountId, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: updateAccountSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const accountId = accountObjectIdSchema.parse(ctx.params.id);
    const result = await accountsService.deleteAccount(ctx.user!.id, accountId, ctx.query);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: deleteAccountQuerySchema,
  },
);

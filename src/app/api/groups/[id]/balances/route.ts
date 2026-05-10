import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { groupsService } from '@/modules/groups/service';

export const GET = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const balances = await groupsService.getBalances(ctx.user!, ctx.params.id);
  return apiSuccess(balances, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

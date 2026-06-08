import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { investmentsService } from '@/modules/investments/service';

export const DELETE = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const result = await investmentsService.deleteTransaction(ctx.user!.id, ctx.params.id);
  return apiSuccess(result, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { loansService } from '@/modules/loans/service';

export const GET = withApi(async (_req, ctx) => {
  const people = await loansService.getPeopleLedger(ctx.user!.id);
  return apiSuccess(people, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

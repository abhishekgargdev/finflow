import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { markLoanNotificationReadSchema } from '@/modules/loans/schema';
import { loansService } from '@/modules/loans/service';

export const PATCH = withApi(
  async (_req, ctx) => {
    const result = await loansService.markNotificationsRead(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: markLoanNotificationReadSchema },
);

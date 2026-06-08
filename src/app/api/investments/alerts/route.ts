import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { markAlertsReadSchema } from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

export const PATCH = withApi<ReturnType<typeof markAlertsReadSchema.parse>>(
  async (_req, ctx) => {
    const result = await investmentsService.markAlertsRead(ctx.user!.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: markAlertsReadSchema },
);

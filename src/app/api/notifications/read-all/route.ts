import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { markAllReadSchema } from '@/modules/notifications/schema';
import { notificationService } from '@/modules/notifications/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await notificationService.markAllRead(ctx.user!.id, ctx.body?.type);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  {
    bodySchema: markAllReadSchema.optional(),
  },
);

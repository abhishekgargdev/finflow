import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { listNotificationsQuerySchema } from '@/modules/notifications/schema';
import { notificationService } from '@/modules/notifications/service';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await notificationService.list(ctx.user!.id, ctx.query);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  {
    querySchema: listNotificationsQuerySchema,
  },
);

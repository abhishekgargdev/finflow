import { apiSuccess } from '@/lib/api-response';
import { HTTP_STATUS } from '@/constants/errors';
import { withApi } from '@/lib/with-api';
import {
  pushSubscribeSchema,
  pushUnsubscribeSchema,
} from '@/modules/notifications/schema';
import { notificationService } from '@/modules/notifications/service';

export const GET = withApi(async (_req, ctx) => {
  const subscriptions = await notificationService.listPushSubscriptions(ctx.user!.id);
  return apiSuccess({ subscriptions }, { requestId: ctx.requestId });
});

export const POST = withApi(
  async (req, ctx) => {
    const userAgent = req.headers.get('user-agent') ?? '';
    const subscription = await notificationService.subscribePush(
      ctx.user!.id,
      ctx.body,
      userAgent,
    );
    return apiSuccess(
      { subscription },
      { status: HTTP_STATUS.CREATED, requestId: ctx.requestId },
    );
  },
  { bodySchema: pushSubscribeSchema },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const result = await notificationService.unsubscribePush(ctx.user!.id, ctx.body.endpoint);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  { bodySchema: pushUnsubscribeSchema },
);

import { apiCreated, apiSuccess } from '@/lib/api-response';
import { getRequestClientMeta } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { pushSubscribeSchema, pushUnsubscribeSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const GET = withApi(
  async (_req, ctx) => {
    const subscriptions = await settingsService.listPushSubscriptions(ctx.user!.id);
    return apiSuccess({ subscriptions }, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const POST = withApi(
  async (req, ctx) => {
    const { userAgent } = getRequestClientMeta(req);
    const subscription = await settingsService.subscribePush(ctx.user!.id, ctx.body, userAgent);
    return apiCreated({ subscription }, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: pushSubscribeSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const data = await settingsService.unsubscribePush(ctx.user!.id, ctx.body.endpoint);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: pushUnsubscribeSchema,
  },
);

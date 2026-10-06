import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { patchNotificationSchema } from '@/modules/notifications/schema';
import { notificationService } from '@/modules/notifications/service';

export const PATCH = withApi(
  async (_req, ctx) => {
    const id = ctx.params.id;
    if (!id) throw new ValidationError('Notification ID is required');
    const result = await notificationService.markRead(ctx.user!.id, id, ctx.body.read);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  {
    bodySchema: patchNotificationSchema,
  },
);

export const DELETE = withApi(async (_req, ctx) => {
  const id = ctx.params.id;
  if (!id) throw new ValidationError('Notification ID is required');
  const result = await notificationService.delete(ctx.user!.id, id);
  return apiSuccess(result, { requestId: ctx.requestId });
});

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { sendGroupReminderSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const POST = withApi<
  ReturnType<typeof sendGroupReminderSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await groupsService.sendReminder(ctx.user!, ctx.params.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: sendGroupReminderSchema, rateLimit: 'AUTH_STRICT' },
);

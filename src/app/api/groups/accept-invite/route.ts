import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { acceptGroupInviteSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await groupsService.acceptInvite(ctx.user!, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: acceptGroupInviteSchema },
);

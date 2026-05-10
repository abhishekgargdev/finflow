import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { addGroupMemberSchema, removeGroupMemberSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const POST = withApi<
  ReturnType<typeof addGroupMemberSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await groupsService.addMember(ctx.user!, ctx.params.id, ctx.body);
    return apiSuccess(result, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: addGroupMemberSchema },
);

export const DELETE = withApi<
  unknown,
  ReturnType<typeof removeGroupMemberSchema.parse>,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await groupsService.removeMember(ctx.user!, ctx.params.id, ctx.query.memberId);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { querySchema: removeGroupMemberSchema },
);

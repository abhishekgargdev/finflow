import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateGroupSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const GET = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const detail = await groupsService.getGroupDetail(ctx.user!, ctx.params.id);
  return apiSuccess(detail, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

export const PATCH = withApi<
  ReturnType<typeof updateGroupSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const updated = await groupsService.updateGroup(ctx.user!, ctx.params.id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: updateGroupSchema },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const result = await groupsService.deleteGroup(ctx.user!, ctx.params.id);
  return apiSuccess(result, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

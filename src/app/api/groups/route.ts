import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createGroupSchema, listGroupsQuerySchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await groupsService.listGroups(ctx.user!, ctx.query);
    return apiSuccess(result.data, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  { querySchema: listGroupsQuerySchema },
);

export const POST = withApi(
  async (_req, ctx) => {
    const group = await groupsService.createGroup(ctx.user!, ctx.body);
    return apiSuccess(group, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: createGroupSchema },
);

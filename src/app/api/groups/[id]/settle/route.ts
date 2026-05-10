import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { recordSettlementSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const GET = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const settlements = await groupsService.listSettlements(ctx.user!, ctx.params.id);
  return apiSuccess(settlements, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

export const POST = withApi<
  ReturnType<typeof recordSettlementSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const settlement = await groupsService.recordSettlement(ctx.user!, ctx.params.id, ctx.body);
    return apiSuccess(settlement, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: recordSettlementSchema },
);

import { z } from 'zod';
import { PRICE_CHART_RANGES } from '@/constants/investments';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateHoldingSchema } from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

const detailQuerySchema = z.object({
  range: z.enum(PRICE_CHART_RANGES).default('1M'),
});

export const GET = withApi<unknown, ReturnType<typeof detailQuerySchema.parse>, { id: string }>(
  async (_req, ctx) => {
    const detail = await investmentsService.getHoldingDetail(
      ctx.user!.id,
      ctx.params.id,
      ctx.query.range,
    );
    return apiSuccess(detail, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { querySchema: detailQuerySchema },
);

export const PATCH = withApi<
  ReturnType<typeof updateHoldingSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const updated = await investmentsService.updateHolding(
      ctx.user!.id,
      ctx.params.id,
      ctx.body,
    );
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: updateHoldingSchema },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const result = await investmentsService.deleteHolding(ctx.user!.id, ctx.params.id);
  return apiSuccess(result, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

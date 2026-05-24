import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateLoanSchema } from '@/modules/loans/schema';
import { loansService } from '@/modules/loans/service';

export const GET = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const detail = await loansService.getLoanDetail(ctx.user!.id, ctx.params.id);
  return apiSuccess(detail, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

export const PATCH = withApi<
  ReturnType<typeof updateLoanSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const updated = await loansService.updateLoan(ctx.user!.id, ctx.params.id, ctx.body);
    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: updateLoanSchema },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const result = await loansService.deleteLoan(ctx.user!.id, ctx.params.id);
  return apiSuccess(result, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

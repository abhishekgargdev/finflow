import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  deleteLoanPaymentQuerySchema,
  recordLoanPaymentSchema,
} from '@/modules/loans/schema';
import { loansService } from '@/modules/loans/service';

export const GET = withApi<unknown, unknown, { id: string }>(async (_req, ctx) => {
  const payments = await loansService.listPayments(ctx.user!.id, ctx.params.id);
  return apiSuccess(payments, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

export const POST = withApi<
  ReturnType<typeof recordLoanPaymentSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await loansService.recordPayment(ctx.user!.id, ctx.params.id, ctx.body);
    return apiSuccess(result, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: recordLoanPaymentSchema },
);

export const DELETE = withApi<
  unknown,
  ReturnType<typeof deleteLoanPaymentQuerySchema.parse>,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await loansService.deletePayment(
      ctx.user!.id,
      ctx.params.id,
      ctx.query.paymentId,
    );
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { querySchema: deleteLoanPaymentQuerySchema },
);

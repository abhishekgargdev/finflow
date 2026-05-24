import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createLoanSchema, listLoansQuerySchema } from '@/modules/loans/schema';
import { loansService } from '@/modules/loans/service';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await loansService.listLoans(ctx.user!.id, ctx.query);
    return apiSuccess(result.items, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
      pagination: result.pagination,
    });
  },
  { querySchema: listLoansQuerySchema },
);

export const POST = withApi(
  async (_req, ctx) => {
    const loan = await loansService.createLoan(ctx.user!.id, ctx.body);
    return apiSuccess(loan, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: createLoanSchema },
);

import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { expenseSummaryQuerySchema } from '@/modules/expenses/schema';
import { expenseService } from '@/modules/expenses/service';

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  if (raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)) {
    return raw as CurrencyCode;
  }
  return DEFAULT_CURRENCY;
}

export const GET = withApi(
  async (_req, ctx) => {
    const summary = await expenseService.getSummary(
      ctx.user!.id,
      ctx.query,
      resolveCurrencyCode(ctx.user?.currency),
    );
    return apiSuccess(summary, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: expenseSummaryQuerySchema,
  },
);

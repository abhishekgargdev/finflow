import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { loansService } from '@/modules/loans/service';

export const GET = withApi(async (_req, ctx) => {
  const currency = (ctx.user?.currency as CurrencyCode | undefined) ?? DEFAULT_CURRENCY;
  const summary = await loansService.getSummary(ctx.user!.id, currency);
  return apiSuccess(summary, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
});

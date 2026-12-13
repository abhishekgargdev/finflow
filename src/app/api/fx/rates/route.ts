import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { fxRateQuerySchema } from '@/modules/fx/schema';
import { fxService } from '@/modules/fx/service';

export const GET = withApi(
  async (_req, ctx) => {
    const { base, quote, date, amountMinor } = ctx.query;

    if (quote && amountMinor !== undefined) {
      const converted = await fxService.convertMinor({
        amountMinor,
        fromCurrency: base,
        toCurrency: quote,
        date,
      });

      return apiSuccess(converted, {
        requestId: ctx.requestId,
        durationMs: Date.now() - ctx.startedAt,
      });
    }

    const snapshot = await fxService.getRatesForDate(base, date);
    return apiSuccess(
      quote
        ? {
            baseCurrency: snapshot.baseCurrency,
            quoteCurrency: quote,
            rate: snapshot.rates[quote],
            dateKey: snapshot.dateKey,
            source: snapshot.source,
          }
        : snapshot,
      {
        requestId: ctx.requestId,
        durationMs: Date.now() - ctx.startedAt,
      },
    );
  },
  {
    requireAuth: true,
    permission: { action: 'read', resource: 'fx' },
    querySchema: fxRateQuerySchema,
  },
);

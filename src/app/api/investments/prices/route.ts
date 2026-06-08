import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { marketDataService } from '@/modules/investments/market-data';
import { batchPricesBodySchema, priceHistoryQuerySchema } from '@/modules/investments/schema';
import { investmentsService } from '@/modules/investments/service';

/**
 * GET /api/investments/prices?symbol=TCS&assetType=stock&exchange=NSE&currency=INR&range=1M
 * Returns live/cached quote and historical price series for a single symbol.
 */
export const GET = withApi<unknown, ReturnType<typeof priceHistoryQuerySchema.parse>>(
  async (_req, ctx) => {
    const [quote, history] = await Promise.all([
      marketDataService.getQuote({
        symbol: ctx.query.symbol,
        assetType: ctx.query.assetType,
        exchange: ctx.query.exchange,
        currency: ctx.query.currency,
      }),
      marketDataService.getPriceHistory({
        symbol: ctx.query.symbol,
        assetType: ctx.query.assetType,
        exchange: ctx.query.exchange,
        currency: ctx.query.currency,
        range: ctx.query.range,
      }),
    ]);

    return apiSuccess(
      { quote, history, range: ctx.query.range },
      {
        requestId: ctx.requestId,
        durationMs: Date.now() - ctx.startedAt,
      },
    );
  },
  { querySchema: priceHistoryQuerySchema },
);

/**
 * POST /api/investments/prices
 * Batch fetches live/cached quotes for up to 40 symbols.
 */
export const POST = withApi<ReturnType<typeof batchPricesBodySchema.parse>>(
  async (_req, ctx) => {
    const quotes = await investmentsService.fetchBatchPrices(ctx.body);
    return apiSuccess(
      { quotes },
      {
        requestId: ctx.requestId,
        durationMs: Date.now() - ctx.startedAt,
      },
    );
  },
  { bodySchema: batchPricesBodySchema },
);

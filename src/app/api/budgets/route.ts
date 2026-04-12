import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createBudgetSchema,
  listBudgetsQuerySchema,
} from '@/modules/expenses/schema';
import { budgetService } from '@/modules/expenses/service';

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  if (raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)) {
    return raw as CurrencyCode;
  }
  return DEFAULT_CURRENCY;
}

export const GET = withApi(
  async (_req, ctx) => {
    const overview = await budgetService.listOverview(
      ctx.user!.id,
      ctx.query,
      resolveCurrencyCode(ctx.user?.currency),
    );
    return apiSuccess(overview, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: listBudgetsQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const created = await budgetService.create(ctx.user!.id, ctx.body);
    return apiCreated(created, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: createBudgetSchema,
  },
);

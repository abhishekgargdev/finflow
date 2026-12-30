import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  aiBudgetPlanRequestSchema,
  generateAiBudgetPlan,
} from '@/modules/expenses/ai-budget-planner';

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  if (raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)) {
    return raw as CurrencyCode;
  }
  return DEFAULT_CURRENCY;
}

export const POST = withApi(
  async (_req, ctx) => {
    const plan = await generateAiBudgetPlan(
      ctx.user!.id,
      ctx.body,
      resolveCurrencyCode(ctx.user?.currency),
    );
    return apiSuccess(plan, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
    bodySchema: aiBudgetPlanRequestSchema,
  },
);

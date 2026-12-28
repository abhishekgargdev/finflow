import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { analyzePortfolioAudit, investmentsService } from '@/modules/investments/server';

export const runtime = 'nodejs';

/**
 * POST /api/investments/ai-portfolio-audit
 * Runs a portfolio-wide educational diversification & health audit across all holdings.
 * Gracefully falls back to deterministic scoring when AI providers are unavailable.
 */
export const POST = withApi(
  async (_req, ctx) => {
    const portfolio = await investmentsService.getPortfolioSummary(ctx.user!.id);
    const audit = await analyzePortfolioAudit(portfolio.holdings, ctx.user!.id);

    return apiSuccess(audit, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

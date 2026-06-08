import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { investmentsService } from '@/modules/investments/service';

const portfolioQuerySchema = z.object({
  refresh: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export const GET = withApi<unknown, ReturnType<typeof portfolioQuerySchema.parse>>(
  async (_req, ctx) => {
    const portfolio = await investmentsService.getPortfolioSummary(
      ctx.user!.id,
      Boolean(ctx.query.refresh),
    );
    return apiSuccess(portfolio, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { querySchema: portfolioQuerySchema },
);

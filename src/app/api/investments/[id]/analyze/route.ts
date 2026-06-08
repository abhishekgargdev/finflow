import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { investmentsService } from '@/modules/investments/service';

/**
 * POST /api/investments/[id]/analyze
 * Explains a holding's move using real price metrics and cached news headlines via AI.
 */
export const POST = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const analysis = await investmentsService.analyzeHolding(ctx.user!.id, ctx.params.id);
    return apiSuccess(analysis, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { rateLimit: 'AI_STRICT' },
);

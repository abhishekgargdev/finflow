import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { helpVoteSchema } from '@/modules/support/schema';
import { supportService } from '@/modules/support/service';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    const data = await supportService.castVote(ctx.user!.id, ctx.body);
    return apiSuccess(data, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: helpVoteSchema,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { supportService } from '@/modules/support/service';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await supportService.getWhatsNewReleases();
    return apiSuccess(data, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

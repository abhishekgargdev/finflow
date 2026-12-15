import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { mediaService } from '@/modules/media/service';

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const usage = await mediaService.usage(ctx.workspaceId);
    return apiSuccess(usage, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    permission: { action: 'read', resource: 'media' },
    rateLimit: 'API_NORMAL',
  },
);

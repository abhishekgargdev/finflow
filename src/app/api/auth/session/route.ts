import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { authService } from '@/modules/auth/service';

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.user) {
      throw new UnauthorizedError();
    }
    const user = await authService.getCurrentUser(ctx.user.id);
    return apiSuccess(
      { user },
      { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
    );
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

import { apiSuccess } from '@/lib/api-response';
import { getRefreshTokenFromRequest } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { settingsService } from '@/modules/settings/server';

export const GET = withApi(
  async (req, ctx) => {
    const refreshToken = getRefreshTokenFromRequest(req);
    const sessions = await settingsService.listActiveSessions(ctx.user!.id, refreshToken);
    return apiSuccess({ sessions }, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const DELETE = withApi(
  async (req, ctx) => {
    const refreshToken = getRefreshTokenFromRequest(req);
    const data = await settingsService.revokeOtherSessions(ctx.user!.id, refreshToken);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  { requireAuth: true, rateLimit: 'AUTH_STRICT' },
);

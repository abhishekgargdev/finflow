import { apiSuccess } from '@/lib/api-response';
import { clearAuthCookies, getRefreshTokenFromRequest } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { authService } from '@/modules/auth/service';

export const POST = withApi(
  async (req, ctx) => {
    await authService.logout(getRefreshTokenFromRequest(req));
    const response = apiSuccess(
      { loggedOut: true },
      { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
    );
    return clearAuthCookies(response);
  },
  {
    requireAuth: false,
    verifyOrigin: true,
    rateLimit: 'API_NORMAL',
  },
);

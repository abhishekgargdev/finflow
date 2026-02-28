import { apiError, apiSuccess } from '@/lib/api-response';
import {
  attachAuthCookies,
  clearAuthCookies,
  getRefreshTokenFromRequest,
  getRequestClientMeta,
} from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { authService } from '@/modules/auth/service';

export const POST = withApi(
  async (req, ctx) => {
    try {
      const result = await authService.refreshSession(
        getRefreshTokenFromRequest(req),
        getRequestClientMeta(req),
      );
      const response = apiSuccess(
        { user: result.user },
        { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
      );
      return attachAuthCookies(response, result);
    } catch (error) {
      return clearAuthCookies(
        apiError(error, {
          requestId: ctx.requestId,
          durationMs: Date.now() - ctx.startedAt,
        }),
      );
    }
  },
  {
    requireAuth: false,
    verifyOrigin: true,
    rateLimit: 'API_NORMAL',
  },
);

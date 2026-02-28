import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  buildGoogleAuthorizeUrl,
  createGoogleOAuthState,
  isGoogleOAuthConfigured,
} from '@/modules/auth/oauth';

export const GET = withApi(
  async (_req, ctx) => {
    if (!isGoogleOAuthConfigured()) {
      return apiSuccess(
        { configured: false, url: null },
        { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
      );
    }

    const { state, nonce } = createGoogleOAuthState();
    const url = buildGoogleAuthorizeUrl(state);

    const response = apiSuccess(
      { configured: true, url },
      { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
    );

    // Unpartitioned SameSite=None cookie so popup callback shares the same cookie jar
    response.cookies.set(APP_CONFIG.OAUTH_STATE_COOKIE_NAME, nonce, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: ROUTES.AUTH_CALLBACK,
      maxAge: 600,
    });

    return response;
  },
  {
    requireAuth: false,
    rateLimit: 'AUTH_STRICT',
  },
);

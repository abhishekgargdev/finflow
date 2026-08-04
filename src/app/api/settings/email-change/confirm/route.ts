import { APP_CONFIG, AUTH_CONFIG } from '@/constants/app';
import { apiSuccess } from '@/lib/api-response';
import { getAuthCookieOptions, signSessionToken } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { emailChangeConfirmSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await settingsService.confirmEmailChange(ctx.user!.id, ctx.body);
    const nextAccessToken = await signSessionToken(result.sessionUser);
    const response = apiSuccess({ email: result.email }, { requestId: ctx.requestId });
    response.cookies.set(
      APP_CONFIG.SESSION_COOKIE_NAME,
      nextAccessToken,
      getAuthCookieOptions(AUTH_CONFIG.ACCESS_TOKEN_TTL_SECONDS),
    );
    return response;
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: emailChangeConfirmSchema,
  },
);

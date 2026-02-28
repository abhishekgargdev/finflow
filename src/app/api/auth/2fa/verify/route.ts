import { AUTH_CONFIG } from '@/constants/app';
import { apiSuccess } from '@/lib/api-response';
import { getAuthCookieOptions } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { twoFactorChallengeSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

const TRUSTED_DEVICE_COOKIE = 'finflow_2fa_trusted';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await settingsService.verifyTwoFactorChallenge(ctx.user!.id, ctx.body);
    const response = apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });

    if (ctx.body.trustDevice) {
      response.cookies.set(
        TRUSTED_DEVICE_COOKIE,
        '1',
        getAuthCookieOptions(AUTH_CONFIG.REMEMBER_ME_TTL_SECONDS),
      );
    }

    return response;
  },
  {
    requireAuth: true,
    verifyOrigin: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: twoFactorChallengeSchema,
  },
);

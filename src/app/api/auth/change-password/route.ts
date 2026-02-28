import { apiSuccess } from '@/lib/api-response';
import { attachAuthCookies, getRequestClientMeta } from '@/lib/auth';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { changePasswordSchema } from '@/modules/auth/schema';
import { authService } from '@/modules/auth/service';

export const POST = withApi(
  async (req, ctx) => {
    if (!ctx.user) {
      throw new UnauthorizedError();
    }
    const result = await authService.changePassword(
      ctx.user.id,
      ctx.body,
      getRequestClientMeta(req),
    );
    const response = apiSuccess(
      { user: result.user },
      { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
    );
    return attachAuthCookies(response, result);
  },
  {
    requireAuth: true,
    verifyOrigin: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: changePasswordSchema,
  },
);

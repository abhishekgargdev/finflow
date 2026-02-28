import { apiSuccess } from '@/lib/api-response';
import { attachAuthCookies, getRequestClientMeta } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { loginSchema } from '@/modules/auth/schema';
import { authService } from '@/modules/auth/service';

export const POST = withApi(
  async (req, ctx) => {
    const result = await authService.login(ctx.body, getRequestClientMeta(req));
    const response = apiSuccess(
      { user: result.user },
      { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
    );
    return attachAuthCookies(response, result);
  },
  {
    requireAuth: false,
    verifyOrigin: true,
    // Per IP+email 5/15m sliding-window rate limit is enforced inside authService.login()
    rateLimit: false,
    bodySchema: loginSchema,
  },
);

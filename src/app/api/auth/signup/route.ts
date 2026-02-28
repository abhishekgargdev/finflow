import { apiCreated } from '@/lib/api-response';
import { attachAuthCookies, getRequestClientMeta } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { signupSchema } from '@/modules/auth/schema';
import { authService } from '@/modules/auth/service';

export const POST = withApi(
  async (req, ctx) => {
    const result = await authService.signup(ctx.body, getRequestClientMeta(req));
    const response = apiCreated(
      { user: result.user },
      { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
    );
    return attachAuthCookies(response, result);
  },
  {
    requireAuth: false,
    verifyOrigin: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: signupSchema,
  },
);

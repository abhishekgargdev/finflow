import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { forgotPasswordSchema } from '@/modules/auth/schema';
import { authService } from '@/modules/auth/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await authService.forgotPassword(ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: false,
    verifyOrigin: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: forgotPasswordSchema,
  },
);

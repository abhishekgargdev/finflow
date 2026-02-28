import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { clearAuthCookies } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { resetPasswordSchema } from '@/modules/auth/schema';
import { authService } from '@/modules/auth/service';

const resetTokenQuerySchema = z.object({
  token: z.string().trim().max(256).default(''),
});

export const GET = withApi(
  async (_req, ctx) => {
    const result = await authService.validateResetToken(ctx.query.token);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: false,
    rateLimit: 'AUTH_STRICT',
    querySchema: resetTokenQuerySchema,
  },
);

export const POST = withApi(
  async (_req, ctx) => {
    const result = await authService.resetPassword(ctx.body);
    const response = apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
    return clearAuthCookies(response);
  },
  {
    requireAuth: false,
    verifyOrigin: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: resetPasswordSchema,
  },
);

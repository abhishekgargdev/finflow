import { apiPaginated } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { loginHistoryQuerySchema } from '@/modules/auth/schema';
import { authService } from '@/modules/auth/service';

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.user) {
      throw new UnauthorizedError();
    }
    const result = await authService.getLoginHistory(ctx.user.id, ctx.query);
    return apiPaginated(result.items, result.pagination, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
    querySchema: loginHistoryQuerySchema,
  },
);

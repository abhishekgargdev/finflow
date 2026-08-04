import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { settingsService } from '@/modules/settings/server';

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const data = await settingsService.revokeSession(ctx.user!.id, ctx.params.id);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  { requireAuth: true, rateLimit: 'AUTH_STRICT' },
);

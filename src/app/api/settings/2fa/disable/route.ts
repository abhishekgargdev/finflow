import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { totpDisableSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const POST = withApi(
  async (_req, ctx) => {
    const data = await settingsService.disableTotp(ctx.user!.id, ctx.body);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: totpDisableSchema,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { deleteAccountRequestSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const POST = withApi(
  async (_req, ctx) => {
    const data = await settingsService.requestAccountDeletion(ctx.user!.id, ctx.body);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: deleteAccountRequestSchema,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { clearAuthCookies } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { deleteAccountConfirmSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const POST = withApi(
  async (_req, ctx) => {
    const data = await settingsService.confirmAccountDeletion(ctx.user!.id, ctx.body);
    const response = apiSuccess(data, { requestId: ctx.requestId });
    return clearAuthCookies(response);
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: deleteAccountConfirmSchema,
  },
);

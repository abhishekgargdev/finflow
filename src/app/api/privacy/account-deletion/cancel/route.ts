import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { cancelAccountDeletionSchema } from '@/modules/privacy/schema';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    const token = ctx.body.token;
    if (!token && !ctx.user) {
      throw new ValidationError('Cancellation token is required.');
    }
    const data = await privacyService.cancelAccountDeletion({
      userId: ctx.user?.id,
      token,
    });
    return apiSuccess(data, { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt });
  },
  {
    requireAuth: false,
    rateLimit: 'AUTH_STRICT',
    bodySchema: cancelAccountDeletionSchema,
  },
);

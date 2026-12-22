import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { restoreBackupPayloadSchema } from '@/modules/privacy/schema';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    const data = await privacyService.restoreJsonBackup(ctx.user!.id, ctx.body);
    return apiSuccess(data, { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: restoreBackupPayloadSchema,
  },
);

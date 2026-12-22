import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { scheduleAccountDeletionSchema } from '@/modules/privacy/schema';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await privacyService.getAccountDeletionStatus(ctx.user!.id);
    return apiSuccess(data, { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt });
  },
  { requireAuth: true },
);

export const POST = withApi(
  async (_req, ctx) => {
    const data = await privacyService.scheduleAccountDeletion(ctx.user!.id, ctx.body);
    return apiSuccess(data, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    bodySchema: scheduleAccountDeletionSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const data = await privacyService.cancelAccountDeletion({ userId: ctx.user!.id });
    return apiSuccess(data, { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
  },
);

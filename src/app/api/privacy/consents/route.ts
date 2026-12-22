import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { recordConsentSchema } from '@/modules/privacy/schema';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await privacyService.listConsents(ctx.user!.id);
    return apiSuccess(data, { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt });
  },
  { requireAuth: true },
);

export const POST = withApi(
  async (_req, ctx) => {
    const data = await privacyService.recordConsent(ctx.user!.id, ctx.body);
    return apiSuccess(data, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: recordConsentSchema,
  },
);

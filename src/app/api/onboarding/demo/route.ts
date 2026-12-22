import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { onboardingService } from '@/modules/onboarding/service';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await onboardingService.loadDemoData(ctx.user!.id);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      status: result.alreadyLoaded ? 200 : 201,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const result = await onboardingService.clearDemoData(ctx.user!.id);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateOnboardingSchema } from '@/modules/onboarding/schema';
import { onboardingService } from '@/modules/onboarding/service';

export const GET = withApi(
  async (_req, ctx) => {
    const state = await onboardingService.getState(ctx.user!.id);
    return apiSuccess(state, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    const updated = await onboardingService.updateOnboarding(ctx.user!.id, ctx.body);
    return apiSuccess(updated, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
    bodySchema: updateOnboardingSchema,
  },
);

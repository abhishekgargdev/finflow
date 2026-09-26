import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateOnboardingSchema } from '@/modules/onboarding/schema';
import { onboardingService } from '@/modules/onboarding/service';

export const GET = withApi(
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
  async ({ user, requestId }) => {
    const state = await onboardingService.getState(user!.id);
    return apiSuccess(state, { requestId });
  },
);

export const PATCH = withApi(
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
    bodySchema: updateOnboardingSchema,
  },
  async ({ user, body, requestId }) => {
    const updated = await onboardingService.updateOnboarding(user!.id, body);
    return apiSuccess(updated, { requestId });
  },
);

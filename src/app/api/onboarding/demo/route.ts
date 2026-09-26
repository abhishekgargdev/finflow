import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { onboardingService } from '@/modules/onboarding/service';

export const POST = withApi(
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
  },
  async ({ user, requestId }) => {
    const result = await onboardingService.loadDemoData(user!.id);
    return apiSuccess(result, { requestId, status: result.alreadyLoaded ? 200 : 201 });
  },
);

export const DELETE = withApi(
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
  },
  async ({ user, requestId }) => {
    const result = await onboardingService.clearDemoData(user!.id);
    return apiSuccess(result, { requestId });
  },
);

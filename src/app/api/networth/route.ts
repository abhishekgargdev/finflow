import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { netWorthService } from '@/modules/networth/server';

export const GET = withApi(
  async (_req, { user, requestId }) => {
    const summary = await netWorthService.getSummary(user!.id);
    return apiSuccess(summary, { requestId });
  },
  {
    requireAuth: true,
  },
);

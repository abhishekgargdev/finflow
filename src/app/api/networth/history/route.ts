import { apiCreated, apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { netWorthHistoryQuerySchema } from '@/modules/networth/schema';
import { netWorthService } from '@/modules/networth/server';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const history = await netWorthService.getHistory(user!.id, query);
    return apiSuccess(history, { requestId });
  },
  {
    requireAuth: true,
    querySchema: netWorthHistoryQuerySchema,
  },
);

export const POST = withApi(
  async (_req, { user, requestId }) => {
    const snapshot = await netWorthService.captureMonthlySnapshot(user!.id, 'manual');
    if (snapshot.created) {
      return apiCreated(snapshot, { requestId });
    }
    return apiSuccess(snapshot, { requestId });
  },
  {
    requireAuth: true,
  },
);

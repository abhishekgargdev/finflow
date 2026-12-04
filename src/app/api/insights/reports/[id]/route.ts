import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightsService } from '@/modules/insights/service';

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const res = await insightsService.deleteInsightReport(user!.id, params.id);
    return apiSuccess(res, { requestId });
  },
);

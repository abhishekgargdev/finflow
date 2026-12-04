import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightsService } from '@/modules/insights/service';

export const GET = withApi<unknown, unknown, { token: string }>(
  async (_req, { params, requestId }) => {
    const data = await insightsService.resolveSharedChart(params.token);
    return apiSuccess(data, { requestId });
  },
  { requireAuth: false, verifyOrigin: false },
);

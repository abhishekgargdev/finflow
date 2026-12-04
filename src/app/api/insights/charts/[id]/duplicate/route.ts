import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightsService } from '@/modules/insights/service';

export const POST = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const copy = await insightsService.duplicateChart(user!.id, params.id);
    return apiSuccess(copy, { requestId, status: HTTP_STATUS.CREATED });
  },
);

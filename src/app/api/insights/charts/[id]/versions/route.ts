import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightsService } from '@/modules/insights/service';

export const GET = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const versions = await insightsService.listVersions(user!.id, params.id);
    return apiSuccess(versions, { requestId });
  },
);

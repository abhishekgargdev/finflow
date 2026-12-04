import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightsService } from '@/modules/insights/service';

export const GET = withApi(async (_req, { requestId }) => {
  const data = insightsService.getMetadata();
  return apiSuccess(data, { requestId });
});

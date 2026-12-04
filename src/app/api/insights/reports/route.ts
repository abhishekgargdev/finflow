import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createInsightReportSchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const GET = withApi(async (_req, { user, requestId }) => {
  const reports = await insightsService.listInsightReports(user!.id);
  return apiSuccess(reports, { requestId });
});

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await insightsService.createInsightReport(user!.id, body);
    return apiSuccess(created, { requestId, status: HTTP_STATUS.CREATED });
  },
  { bodySchema: createInsightReportSchema },
);

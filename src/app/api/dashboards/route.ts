import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardLayoutService } from '@/modules/insights/dashboard-layout-service';
import { createDashboardSchema } from '@/modules/insights/schema';

export const GET = withApi(async (_req, { user, requestId }) => {
  const dashboards = await dashboardLayoutService.listDashboards(user!.id);
  return apiSuccess(dashboards, { requestId });
});

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await dashboardLayoutService.createDashboard(user!.id, body);
    return apiSuccess(created, { requestId, status: HTTP_STATUS.CREATED });
  },
  { bodySchema: createDashboardSchema },
);

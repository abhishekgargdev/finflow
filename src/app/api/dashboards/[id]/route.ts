import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardLayoutService } from '@/modules/insights/dashboard-layout-service';
import { updateDashboardSchema } from '@/modules/insights/schema';

export const GET = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const dashboard = await dashboardLayoutService.getDashboardById(user!.id, params.id);
    return apiSuccess(dashboard, { requestId });
  },
);

export const PATCH = withApi<
  ReturnType<typeof updateDashboardSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, { user, params, body, requestId }) => {
    const updated = await dashboardLayoutService.updateDashboard(user!.id, params.id, body);
    return apiSuccess(updated, { requestId });
  },
  { bodySchema: updateDashboardSchema },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const result = await dashboardLayoutService.deleteDashboard(user!.id, params.id);
    return apiSuccess(result, { requestId });
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardLayoutService } from '@/modules/insights/dashboard-layout-service';
import { patchDashboardLayoutSchema } from '@/modules/insights/schema';

export const PATCH = withApi<
  ReturnType<typeof patchDashboardLayoutSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, { user, params, body, requestId }) => {
    const updated = await dashboardLayoutService.patchLayout(user!.id, params.id, body);
    return apiSuccess(updated, { requestId });
  },
  { bodySchema: patchDashboardLayoutSchema },
);

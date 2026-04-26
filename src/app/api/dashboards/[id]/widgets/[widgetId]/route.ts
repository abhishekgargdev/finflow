import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardLayoutService } from '@/modules/insights/dashboard-layout-service';

export const DELETE = withApi<unknown, unknown, { id: string; widgetId: string }>(
  async (_req, { user, params, requestId }) => {
    const updated = await dashboardLayoutService.removeWidget(
      user!.id,
      params.id,
      params.widgetId,
    );
    return apiSuccess(updated, { requestId });
  },
);

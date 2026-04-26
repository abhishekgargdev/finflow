import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { dashboardLayoutService } from '@/modules/insights/dashboard-layout-service';
import { addDashboardWidgetSchema } from '@/modules/insights/schema';

export const POST = withApi<
  ReturnType<typeof addDashboardWidgetSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, { user, params, body, requestId }) => {
    const updated = await dashboardLayoutService.addWidget(user!.id, params.id, body);
    return apiSuccess(updated, { requestId, status: HTTP_STATUS.CREATED });
  },
  { bodySchema: addDashboardWidgetSchema },
);

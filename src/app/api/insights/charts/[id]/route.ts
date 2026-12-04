import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateChartSchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const GET = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const chart = await insightsService.getChartById(user!.id, params.id);
    return apiSuccess(chart, { requestId });
  },
);

export const PATCH = withApi<
  Parameters<typeof insightsService.updateChart>[2],
  unknown,
  { id: string }
>(
  async (_req, { user, params, body, requestId }) => {
    const updated = await insightsService.updateChart(user!.id, params.id, body);
    return apiSuccess(updated, { requestId });
  },
  { bodySchema: updateChartSchema },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, { user, params, requestId }) => {
    const result = await insightsService.deleteChart(user!.id, params.id);
    return apiSuccess(result, { requestId });
  },
);

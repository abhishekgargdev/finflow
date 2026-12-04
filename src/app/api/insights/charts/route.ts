import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createChartSchema, listChartsQuerySchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await insightsService.listCharts(user!.id, query);
    return apiSuccess(result.items, {
      requestId,
      pagination: result.pagination,
    });
  },
  { querySchema: listChartsQuerySchema },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await insightsService.createChart(user!.id, body);
    return apiSuccess(created, { requestId, status: HTTP_STATUS.CREATED });
  },
  { bodySchema: createChartSchema },
);

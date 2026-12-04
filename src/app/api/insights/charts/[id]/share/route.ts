import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createChartShareSchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const POST = withApi<
  ReturnType<typeof createChartShareSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, { user, params, body, requestId }) => {
    const link = await insightsService.createShareLink(user!.id, params.id, body.expiresInDays);
    return apiSuccess(link, { requestId, status: HTTP_STATUS.CREATED });
  },
  { bodySchema: createChartShareSchema },
);

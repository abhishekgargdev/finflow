import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { insightsService } from '@/modules/insights/service';

const restorePayloadSchema = z.object({
  version: z.number().int().min(1).optional(),
});

export const POST = withApi<z.infer<typeof restorePayloadSchema>, unknown, { id: string }>(
  async (_req, { user, params, body, requestId }) => {
    const restored = body.version
      ? await insightsService.restoreVersion(user!.id, params.id, body.version)
      : await insightsService.restoreDeletedChart(user!.id, params.id);
    return apiSuccess(restored, { requestId });
  },
  { bodySchema: restorePayloadSchema },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { trashItemParamsSchema } from '@/modules/trash/schema';
import { trashService } from '@/modules/trash/service';

export const DELETE = withApi<unknown, unknown, { entity: string; id: string }>(
  async (_req, { user, params, requestId, startedAt }) => {
    const parsed = trashItemParamsSchema.parse(params);
    const data = await trashService.deleteForever(user!.id, parsed.entity, parsed.id);
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    requireAuth: true,
  },
);

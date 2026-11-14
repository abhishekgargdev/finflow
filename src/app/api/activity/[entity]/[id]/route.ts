import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { entityHistoryParamsSchema } from '@/modules/activity/schema';
import { auditService } from '@/modules/activity/service';

export const GET = withApi<unknown, unknown, { entity: string; id: string }>(
  async (_req, { user, params, requestId, startedAt }) => {
    const parsed = entityHistoryParamsSchema.parse(params);
    const data = await auditService.getEntityHistory(user!.id, parsed.entity, parsed.id);
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    requireAuth: true,
  },
);

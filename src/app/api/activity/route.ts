import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { listActivityQuerySchema } from '@/modules/activity/schema';
import { auditService } from '@/modules/activity/service';

export const GET = withApi(
  async (_req, { user, query, requestId, startedAt }) => {
    const data = await auditService.listActivity(user!.id, query);
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    requireAuth: true,
    querySchema: listActivityQuerySchema,
  },
);

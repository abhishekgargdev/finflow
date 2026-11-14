import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { listTrashQuerySchema } from '@/modules/trash/schema';
import { trashService } from '@/modules/trash/service';

export const GET = withApi(
  async (_req, { user, query, requestId, startedAt }) => {
    const data = await trashService.listTrash(user!.id, query);
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    requireAuth: true,
    querySchema: listTrashQuerySchema,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { globalSearchQuerySchema } from '@/modules/search/schema';
import { searchService } from '@/modules/search/service';

export const GET = withApi(
  async (_req, { user, query, requestId, startedAt }) => {
    const data = await searchService.globalSearch(user!.id, query);
    return apiSuccess(data, { requestId, durationMs: Date.now() - startedAt });
  },
  {
    requireAuth: true,
    querySchema: globalSearchQuerySchema,
  },
);

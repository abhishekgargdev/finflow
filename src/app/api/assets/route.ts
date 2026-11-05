import { apiCreated, apiPaginated } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createAssetSchema, listAssetsQuerySchema } from '@/modules/networth/schema';
import { netWorthService } from '@/modules/networth/server';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await netWorthService.listAssets(user!.id, query);
    return apiPaginated(result.items, result.pagination, { requestId });
  },
  {
    requireAuth: true,
    querySchema: listAssetsQuerySchema,
  },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await netWorthService.createAsset(user!.id, body);
    return apiCreated(created, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: createAssetSchema,
  },
);

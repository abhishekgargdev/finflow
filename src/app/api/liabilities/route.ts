import { apiCreated, apiPaginated } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createLiabilitySchema, listLiabilitiesQuerySchema } from '@/modules/networth/schema';
import { netWorthService } from '@/modules/networth/server';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await netWorthService.listLiabilities(user!.id, query);
    return apiPaginated(result.items, result.pagination, { requestId });
  },
  {
    requireAuth: true,
    querySchema: listLiabilitiesQuerySchema,
  },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await netWorthService.createLiability(user!.id, body);
    return apiCreated(created, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: createLiabilitySchema,
  },
);

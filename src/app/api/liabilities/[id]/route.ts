import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateLiabilitySchema } from '@/modules/networth/schema';
import { netWorthService } from '@/modules/networth/server';

const liabilityIdParamSchema = z.object({
  id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid liability identifier'),
});

export const GET = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = liabilityIdParamSchema.parse(params);
    const liability = await netWorthService.getLiability(user!.id, id);
    return apiSuccess(liability, { requestId });
  },
  {
    requireAuth: true,
  },
);

export const PATCH = withApi(
  async (_req, { user, params, body, requestId }) => {
    const { id } = liabilityIdParamSchema.parse(params);
    const updated = await netWorthService.updateLiability(user!.id, id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateLiabilitySchema,
  },
);

export const DELETE = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = liabilityIdParamSchema.parse(params);
    const result = await netWorthService.deleteLiability(user!.id, id);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
  },
);

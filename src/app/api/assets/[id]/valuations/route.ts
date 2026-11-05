import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { recordAssetValuationSchema } from '@/modules/networth/schema';
import { netWorthService } from '@/modules/networth/server';

const assetIdParamSchema = z.object({
  id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid asset identifier'),
});

export const POST = withApi(
  async (_req, { user, params, body, requestId }) => {
    const { id } = assetIdParamSchema.parse(params);
    const updated = await netWorthService.recordAssetValuation(user!.id, id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: recordAssetValuationSchema,
  },
);

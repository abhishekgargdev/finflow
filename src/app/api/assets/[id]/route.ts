import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateAssetSchema } from '@/modules/networth/schema';
import { netWorthService } from '@/modules/networth/server';

const assetIdParamSchema = z.object({
  id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid asset identifier'),
});

export const GET = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = assetIdParamSchema.parse(params);
    const asset = await netWorthService.getAsset(user!.id, id);
    return apiSuccess(asset, { requestId });
  },
  {
    requireAuth: true,
  },
);

export const PATCH = withApi(
  async (_req, { user, params, body, requestId }) => {
    const { id } = assetIdParamSchema.parse(params);
    const updated = await netWorthService.updateAsset(user!.id, id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateAssetSchema,
  },
);

export const DELETE = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = assetIdParamSchema.parse(params);
    const result = await netWorthService.deleteAsset(user!.id, id);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
  },
);

import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { netWorthService } from '@/modules/networth/server';

const assetIdParamSchema = z.object({
  id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid asset identifier'),
});

export const POST = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = assetIdParamSchema.parse(params);
    const review = await netWorthService.generateAiValuationReview(user!.id, id);
    return apiSuccess(review, { requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'AI_STRICT',
  },
);

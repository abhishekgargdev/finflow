import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { newsletterTokenQuerySchema } from '@/modules/marketing/schema';
import { confirmNewsletterSubscription } from '@/modules/marketing/service';

export const GET = withApi(
  async (_req, { query, requestId }) => {
    const result = await confirmNewsletterSubscription(query.token);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: false,
    rateLimit: 'API_NORMAL',
    querySchema: newsletterTokenQuerySchema,
  },
);

import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { newsletterSubscribeSchema } from '@/modules/marketing/schema';
import { subscribeNewsletter } from '@/modules/marketing/service';

export const POST = withApi(
  async (_req, { body, requestId }) => {
    const result = await subscribeNewsletter(body);
    return apiSuccess(result, { requestId, status: HTTP_STATUS.CREATED });
  },
  {
    requireAuth: false,
    rateLimit: 'NEWSLETTER_HOURLY',
    bodySchema: newsletterSubscribeSchema,
  },
);

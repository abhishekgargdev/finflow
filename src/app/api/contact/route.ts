import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { getRequestClientMeta } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { contactMessageSchema } from '@/modules/marketing/schema';
import { submitContactMessage } from '@/modules/marketing/service';

export const POST = withApi(
  async (req, { body, requestId }) => {
    const meta = getRequestClientMeta(req);
    const result = await submitContactMessage(body, meta);
    return apiSuccess(result, { requestId, status: HTTP_STATUS.CREATED });
  },
  {
    requireAuth: false,
    rateLimit: 'CONTACT_HOURLY',
    bodySchema: contactMessageSchema,
  },
);

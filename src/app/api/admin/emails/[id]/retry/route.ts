import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { adminService } from '@/modules/admin/server';

interface EmailLogIdParams {
  id: string;
}

export const POST = withApi<unknown, unknown, EmailLogIdParams>(
  async (_req, { user, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const result = await adminService.retryEmailLog(user, params.id);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { adminService } from '@/modules/admin/server';

interface JobKeyParams {
  jobKey: string;
}

export const POST = withApi<unknown, unknown, JobKeyParams>(
  async (_req, { user, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const result = await adminService.triggerCronJob(user, params.jobKey);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

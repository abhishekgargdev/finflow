import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { adminService } from '@/modules/admin/server';

export const GET = withApi(
  async (_req, { requestId }) => {
    const payload = await adminService.getActiveAnnouncementsForUsers();
    return apiSuccess(payload, { requestId });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

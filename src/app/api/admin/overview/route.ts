import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { adminService } from '@/modules/admin/server';

export const GET = withApi(
  async (_req, { requestId }) => {
    const overview = await adminService.getOverview();
    return apiSuccess(overview, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

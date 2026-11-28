import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { adminInboxQuerySchema, type AdminInboxQuery } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

export const GET = withApi<unknown, AdminInboxQuery>(
  async (_req, { query, requestId }) => {
    const result = await adminService.listInbox(query);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    querySchema: adminInboxQuerySchema,
    rateLimit: 'API_NORMAL',
  },
);

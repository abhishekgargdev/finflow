import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { adminUsersQuerySchema, type AdminUsersQuery } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

export const GET = withApi<unknown, AdminUsersQuery>(
  async (_req, { query, requestId }) => {
    const result = await adminService.listUsers(query);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    querySchema: adminUsersQuerySchema,
    rateLimit: 'API_NORMAL',
  },
);

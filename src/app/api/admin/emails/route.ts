import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { adminEmailLogsQuerySchema, type AdminEmailLogsQuery } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

export const GET = withApi<unknown, AdminEmailLogsQuery>(
  async (_req, { query, requestId }) => {
    const result = await adminService.listEmailLogs(query);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    querySchema: adminEmailLogsQuerySchema,
    rateLimit: 'API_NORMAL',
  },
);

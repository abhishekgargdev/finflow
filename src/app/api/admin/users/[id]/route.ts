import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { adminUserActionSchema, type AdminUserActionInput } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

interface UserIdParams {
  id: string;
}

export const GET = withApi<unknown, unknown, UserIdParams>(
  async (_req, { params, requestId }) => {
    const detail = await adminService.getUserDetail(params.id);
    return apiSuccess(detail, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

export const PATCH = withApi<AdminUserActionInput, unknown, UserIdParams>(
  async (_req, { user, body, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const result = await adminService.performUserAction(user, params.id, body);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    bodySchema: adminUserActionSchema,
    rateLimit: 'API_NORMAL',
  },
);

export const DELETE = withApi<unknown, unknown, UserIdParams>(
  async (_req, { user, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const result = await adminService.deleteUserOnRequest(user, params.id);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

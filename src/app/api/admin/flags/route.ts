import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { updateFeatureFlagsSchema, type UpdateFeatureFlagsInput } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

export const GET = withApi(
  async (_req, { requestId }) => {
    const flags = await adminService.getFeatureFlags();
    return apiSuccess(flags, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

export const PATCH = withApi<UpdateFeatureFlagsInput>(
  async (_req, { user, body, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const updated = await adminService.updateFeatureFlags(user, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    bodySchema: updateFeatureFlagsSchema,
    rateLimit: 'API_NORMAL',
  },
);

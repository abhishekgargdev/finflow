import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { createAnnouncementSchema, type CreateAnnouncementInput } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

export const GET = withApi(
  async (_req, { requestId }) => {
    const items = await adminService.listAnnouncements();
    return apiSuccess(items, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

export const POST = withApi<CreateAnnouncementInput>(
  async (_req, { user, body, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const created = await adminService.createAnnouncement(user, body);
    return apiSuccess(created, { requestId, status: HTTP_STATUS.CREATED });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    bodySchema: createAnnouncementSchema,
    rateLimit: 'API_NORMAL',
  },
);

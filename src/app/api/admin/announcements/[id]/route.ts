import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { updateAnnouncementSchema, type UpdateAnnouncementInput } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

interface AnnouncementIdParams {
  id: string;
}

export const PATCH = withApi<UpdateAnnouncementInput, unknown, AnnouncementIdParams>(
  async (_req, { user, body, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const updated = await adminService.updateAnnouncement(user, params.id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    bodySchema: updateAnnouncementSchema,
    rateLimit: 'API_NORMAL',
  },
);

export const DELETE = withApi<unknown, unknown, AnnouncementIdParams>(
  async (_req, { user, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const result = await adminService.deleteAnnouncement(user, params.id);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    rateLimit: 'API_NORMAL',
  },
);

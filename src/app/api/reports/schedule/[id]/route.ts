import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { reportsService, updateScheduleSchema } from '@/modules/reports/server';

export const runtime = 'nodejs';

export const PATCH = withApi(
  async (_req, { user, body, params, requestId }) => {
    const id = params.id;
    if (!id) throw new ValidationError('Schedule ID is required');
    const updated = await reportsService.updateSchedule(user!.id, id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateScheduleSchema,
  },
);

export const DELETE = withApi(
  async (_req, { user, params, requestId }) => {
    const id = params.id;
    if (!id) throw new ValidationError('Schedule ID is required');
    const deleted = await reportsService.deleteSchedule(user!.id, id);
    return apiSuccess(deleted, { requestId });
  },
  {
    requireAuth: true,
  },
);

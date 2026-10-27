import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createScheduleSchema, reportsService } from '@/modules/reports/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, { user, requestId }) => {
    const schedules = await reportsService.listSchedules(user!.id);
    return apiSuccess(schedules, { requestId });
  },
  {
    requireAuth: true,
  },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await reportsService.createSchedule(user!.id, user!.email, body);
    return apiSuccess(created, { requestId, status: 201 });
  },
  {
    requireAuth: true,
    bodySchema: createScheduleSchema,
  },
);

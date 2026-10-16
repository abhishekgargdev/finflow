import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  calendarQuerySchema,
  rescheduleCalendarEventSchema,
} from '@/modules/bills/schema';
import { billsService } from '@/modules/bills/service';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await billsService.getCalendar(user!.id, query);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    querySchema: calendarQuerySchema,
  },
);

export const PATCH = withApi(
  async (_req, { user, body, requestId }) => {
    const result = await billsService.rescheduleCalendarBill(user!.id, body);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: rescheduleCalendarEventSchema,
  },
);

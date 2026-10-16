import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { billsQuerySchema, createBillSchema } from '@/modules/bills/schema';
import { billsService } from '@/modules/bills/service';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await billsService.listBills(user!.id, query);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    querySchema: billsQuerySchema,
  },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await billsService.createBill(user!.id, body);
    return apiSuccess(created, { requestId, status: HTTP_STATUS.CREATED });
  },
  {
    requireAuth: true,
    bodySchema: createBillSchema,
  },
);

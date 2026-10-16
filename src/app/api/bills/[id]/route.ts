import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { billIdParamSchema, updateBillSchema } from '@/modules/bills/schema';
import { billsService } from '@/modules/bills/service';

export const GET = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = billIdParamSchema.parse(params);
    const bill = await billsService.getBillById(user!.id, id);
    return apiSuccess(bill, { requestId });
  },
  {
    requireAuth: true,
  },
);

export const PATCH = withApi(
  async (_req, { user, params, body, requestId }) => {
    const { id } = billIdParamSchema.parse(params);
    const updated = await billsService.updateBill(user!.id, id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateBillSchema,
  },
);

export const DELETE = withApi(
  async (_req, { user, params, requestId }) => {
    const { id } = billIdParamSchema.parse(params);
    await billsService.deleteBill(user!.id, id);
    return apiSuccess({ deleted: true, id }, { requestId });
  },
  {
    requireAuth: true,
  },
);

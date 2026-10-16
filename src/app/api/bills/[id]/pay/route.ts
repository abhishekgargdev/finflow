import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { billIdParamSchema, payBillSchema } from '@/modules/bills/schema';
import { billsService } from '@/modules/bills/service';

export const POST = withApi(
  async (_req, { user, params, body, requestId }) => {
    const { id } = billIdParamSchema.parse(params);
    const result = await billsService.payBill(user!.id, id, body);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: payBillSchema,
  },
);

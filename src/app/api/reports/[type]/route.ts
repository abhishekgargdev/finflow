import type { CurrencyCode } from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import {
  reportRunQuerySchema,
  reportTypeParamSchema,
  reportsService,
} from '@/modules/reports/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, { user, query, params, requestId }) => {
    const parsedParam = reportTypeParamSchema.safeParse(params);
    if (!parsedParam.success) {
      throw new ValidationError('Unsupported report type');
    }

    const result = await reportsService.runReport(
      user!.id,
      user!.currency as CurrencyCode,
      parsedParam.data.type,
      query,
    );

    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    querySchema: reportRunQuerySchema,
  },
);

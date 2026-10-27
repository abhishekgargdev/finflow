import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import {
  createSavedReportSchema,
  listSavedReportsQuerySchema,
  reportsService,
} from '@/modules/reports/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, { user, query, requestId }) => {
    const result = await reportsService.listSavedReports(user!.id, query);
    return apiSuccess(result.items, {
      requestId,
      pagination: result.pagination,
    });
  },
  {
    requireAuth: true,
    querySchema: listSavedReportsQuerySchema,
  },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const created = await reportsService.createSavedReport(user!.id, body);
    return apiSuccess(created, { requestId, status: 201 });
  },
  {
    requireAuth: true,
    bodySchema: createSavedReportSchema,
  },
);

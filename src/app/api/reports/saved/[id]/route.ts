import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { reportsService, updateSavedReportSchema } from '@/modules/reports/server';

export const runtime = 'nodejs';

export const PATCH = withApi(
  async (_req, { user, body, params, requestId }) => {
    const id = params.id;
    if (!id) throw new ValidationError('Saved report ID is required');
    const updated = await reportsService.updateSavedReport(user!.id, id, body);
    return apiSuccess(updated, { requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateSavedReportSchema,
  },
);

export const DELETE = withApi(
  async (_req, { user, params, requestId }) => {
    const id = params.id;
    if (!id) throw new ValidationError('Saved report ID is required');
    const deleted = await reportsService.deleteSavedReport(user!.id, id);
    return apiSuccess(deleted, { requestId });
  },
  {
    requireAuth: true,
  },
);

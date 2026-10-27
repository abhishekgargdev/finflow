import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { createShareLinkSchema, reportsService } from '@/modules/reports/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, { user, requestId }) => {
    const links = await reportsService.listShareLinks(user!.id);
    return apiSuccess(links, { requestId });
  },
  {
    requireAuth: true,
  },
);

export const POST = withApi(
  async (_req, { user, body, requestId }) => {
    const link = await reportsService.createShareLink(user!.id, body);
    return apiSuccess(link, { requestId, status: 201 });
  },
  {
    requireAuth: true,
    bodySchema: createShareLinkSchema,
  },
);

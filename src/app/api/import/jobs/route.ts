import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { importExportService, listImportJobsQuerySchema } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await importExportService.listJobs(ctx.user!.id, ctx.query);

    return apiSuccess(result.items, {
      pagination: result.pagination,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    querySchema: listImportJobsQuerySchema,
  },
);

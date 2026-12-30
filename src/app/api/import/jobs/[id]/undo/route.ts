import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { importExportService } from '@/modules/import-export/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const updated = await importExportService.undoJob(ctx.user!.id, ctx.params.id);

    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

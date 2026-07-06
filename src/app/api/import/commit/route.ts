import type { CurrencyCode } from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { commitImportSchema, importExportService } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await importExportService.commitImport(
      ctx.user!.id,
      ctx.body,
      ctx.user!.currency as CurrencyCode,
    );

    return apiSuccess(result, {
      status: 201,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: commitImportSchema,
  },
);

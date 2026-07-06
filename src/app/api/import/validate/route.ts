import type { CurrencyCode } from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { importExportService, validateImportSchema } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    const result = await importExportService.validateImport(
      ctx.user!.id,
      ctx.body,
      ctx.user!.currency as CurrencyCode,
    );

    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    bodySchema: validateImportSchema,
  },
);

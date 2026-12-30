import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { commitImportSchema, importExportService } from '@/modules/import-export/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  return raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)
    ? (raw as CurrencyCode)
    : DEFAULT_CURRENCY;
}

export const POST = withApi(
  async (_req, ctx) => {
    const result = await importExportService.commitImport(
      ctx.user!.id,
      ctx.body,
      resolveCurrencyCode(ctx.user!.currency),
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

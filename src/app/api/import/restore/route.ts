import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { IMPORT_LIMITS } from '@/constants/import-export';
import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { importExportService, restoreBackupRequestSchema } from '@/modules/import-export/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const RESTORE_ENVELOPE_HEADROOM_BYTES = 64 * 1024;

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  return raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)
    ? (raw as CurrencyCode)
    : DEFAULT_CURRENCY;
}

export const POST = withApi(
  async (req, ctx) => {
    const contentLength = Number(req.headers.get('content-length') ?? '0');
    if (contentLength > IMPORT_LIMITS.MAX_JSON_BACKUP_BYTES + RESTORE_ENVELOPE_HEADROOM_BYTES) {
      throw new ValidationError('Backup file exceeds the 10 MB size limit');
    }

    const result = await importExportService.restoreJsonBackup(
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
    bodySchema: restoreBackupRequestSchema,
  },
);

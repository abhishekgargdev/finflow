import { z } from 'zod';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { IMPORT_LIMITS } from '@/constants/import-export';
import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { importEntityTypeSchema, importExportService } from '@/modules/import-export/server';
import { mediaService } from '@/modules/media/service';

export const runtime = 'nodejs';
export const maxDuration = 60;

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  return raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)
    ? (raw as CurrencyCode)
    : DEFAULT_CURRENCY;
}

const jsonParseBodySchema = z.object({
  mediaId: z.string().trim().min(1).max(120),
  targetType: importEntityTypeSchema.default('expenses'),
  sheetName: z.string().trim().min(1).max(120).optional(),
});

async function loadBufferFromDataOrUrl(deliveryUrl: string): Promise<Buffer> {
  if (deliveryUrl.startsWith('data:')) {
    const commaIdx = deliveryUrl.indexOf(',');
    if (commaIdx < 0) {
      throw new ValidationError('Invalid uploaded import file payload');
    }
    const base64 = deliveryUrl.slice(commaIdx + 1);
    return Buffer.from(base64, 'base64');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(deliveryUrl);
  } catch {
    throw new ValidationError('Invalid uploaded import file URL');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new ValidationError('Unsupported upload file protocol');
  }

  const res = await fetch(parsedUrl.toString());
  if (!res.ok) {
    throw new ValidationError('Could not retrieve uploaded import file for parsing');
  }
  return Buffer.from(await res.arrayBuffer());
}

export const POST = withApi(
  async (req, ctx) => {
    const contentType = req.headers.get('content-type') ?? '';
    const scope = {
      userId: ctx.user!.id,
      workspaceId: ctx.workspaceId ?? ctx.user!.id,
      userRole: ctx.user!.role,
    };

    if (contentType.includes('application/json')) {
      let rawJson: unknown;
      try {
        rawJson = await req.json();
      } catch {
        throw new ValidationError('Request body must be valid JSON');
      }
      const parsedBody = jsonParseBodySchema.parse(rawJson);
      const asset = await mediaService.getAsset(scope, parsedBody.mediaId);
      if (asset.kind !== 'import_file') {
        throw new ValidationError('Media asset must use the import_file kind');
      }

      try {
        const buffer = await loadBufferFromDataOrUrl(asset.deliveryUrl);
        const result = await importExportService.parseFile(
          buffer,
          asset.originalName,
          parsedBody.targetType,
          parsedBody.sheetName,
          resolveCurrencyCode(ctx.user!.currency),
        );
        return apiSuccess(result, {
          requestId: ctx.requestId,
          durationMs: Date.now() - ctx.startedAt,
        });
      } finally {
        await mediaService.delete(scope, asset.id).catch(() => undefined);
      }
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new ValidationError('Request must be multipart/form-data with a file field');
    }

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      throw new ValidationError('Please upload a .xlsx, .csv, or .json file');
    }

    if (fileEntry.size === 0) {
      throw new ValidationError('Uploaded file is empty');
    }
    const isJsonFile = fileEntry.name.toLowerCase().endsWith('.json');
    const maxBytes = isJsonFile
      ? IMPORT_LIMITS.MAX_JSON_BACKUP_BYTES
      : IMPORT_LIMITS.MAX_FILE_BYTES;
    if (fileEntry.size > maxBytes) {
      throw new ValidationError(
        `Uploaded file exceeds the ${isJsonFile ? '10 MB' : '5 MB'} size limit`,
      );
    }

    const targetTypeEntry = formData.get('targetType');
    const targetTypeRaw =
      typeof targetTypeEntry === 'string' && targetTypeEntry.trim()
        ? targetTypeEntry.trim()
        : 'expenses';
    const targetType = importEntityTypeSchema.parse(targetTypeRaw);
    const sheetNameRaw = formData.get('sheetName');
    const sheetName =
      typeof sheetNameRaw === 'string' && sheetNameRaw.trim() ? sheetNameRaw.trim() : undefined;

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const result = await importExportService.parseFile(
      buffer,
      fileEntry.name,
      targetType,
      sheetName,
      resolveCurrencyCode(ctx.user!.currency),
    );

    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
  },
);

import { NextResponse } from 'next/server';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { withApi } from '@/lib/with-api';
import { importExportService, templateQuerySchema } from '@/modules/import-export/server';

export const runtime = 'nodejs';

function resolveCurrencyCode(raw: string | undefined): CurrencyCode {
  return raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)
    ? (raw as CurrencyCode)
    : DEFAULT_CURRENCY;
}

export const GET = withApi(
  async (_req, ctx) => {
    const { buffer, filename } = await importExportService.generateTemplate(
      ctx.user!.id,
      ctx.query.type,
      resolveCurrencyCode(ctx.user!.currency),
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
  {
    requireAuth: true,
    querySchema: templateQuerySchema,
  },
);

import { NextResponse } from 'next/server';
import type { CurrencyCode } from '@/constants/currencies';
import { withApi } from '@/lib/with-api';
import { importExportService, templateQuerySchema } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const { buffer, filename } = await importExportService.generateTemplate(
      ctx.user!.id,
      ctx.query.type,
      ctx.user!.currency as CurrencyCode,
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

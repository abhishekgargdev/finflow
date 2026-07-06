import { NextResponse } from 'next/server';
import type { CurrencyCode } from '@/constants/currencies';
import { withApi } from '@/lib/with-api';
import { exportQuerySchema, importExportService } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const result = await importExportService.buildExport(
      ctx.user!.id,
      ctx.query,
      ctx.user!.email,
      ctx.user!.currency as CurrencyCode,
    );

    const headers = {
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };

    if (Buffer.isBuffer(result.body)) {
      return new NextResponse(new Uint8Array(result.body), { status: 200, headers });
    }

    return new NextResponse(result.body, { status: 200, headers });
  },
  {
    requireAuth: true,
    querySchema: exportQuerySchema,
  },
);

import { NextResponse } from 'next/server';
import { withApi } from '@/lib/with-api';
import { errorReportRequestSchema, importExportService } from '@/modules/import-export/server';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, ctx) => {
    const { buffer, filename } = await importExportService.generateErrorReport(ctx.body);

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
    bodySchema: errorReportRequestSchema,
  },
);

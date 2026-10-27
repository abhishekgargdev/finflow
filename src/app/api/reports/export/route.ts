import { NextResponse } from 'next/server';
import type { CurrencyCode } from '@/constants/currencies';
import { withApi } from '@/lib/with-api';
import { exportReportSchema, reportsService } from '@/modules/reports/server';

export const runtime = 'nodejs';

export const POST = withApi(
  async (_req, { user, body }) => {
    const result = await reportsService.exportReport(
      user!.id,
      user!.currency as CurrencyCode,
      body,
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
    bodySchema: exportReportSchema,
  },
);

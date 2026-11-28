import { NextResponse } from 'next/server';
import { withApi } from '@/lib/with-api';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const { buffer, filename } = await privacyService.exportPersonalDataZip(ctx.user!.id);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
  },
);

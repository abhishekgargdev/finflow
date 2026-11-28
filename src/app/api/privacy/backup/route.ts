import { NextResponse } from 'next/server';
import { withApi } from '@/lib/with-api';
import { privacyService } from '@/modules/privacy/service';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    const backup = await privacyService.exportJsonBackup(ctx.user!.id);
    const filename = `finflow-backup-${backup.exportedAt.slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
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

import { NextResponse } from 'next/server';
import { withApi } from '@/lib/with-api';
import { exportChartQuerySchema } from '@/modules/insights/schema';
import { insightsService } from '@/modules/insights/service';

export const runtime = 'nodejs';

export const GET = withApi<unknown, ReturnType<typeof exportChartQuerySchema.parse>, { id: string }>(
  async (_req, { user, params, query }) => {
    const resolvedFormat = query.format === 'png' ? 'svg' : query.format;
    const exported = await insightsService.exportChart(
      user!.id,
      params.id,
      resolvedFormat,
      query.preset || query.from || query.to
        ? { preset: query.preset, from: query.from, to: query.to }
        : undefined,
    );

    return new NextResponse(new Uint8Array(exported.buffer), {
      status: 200,
      headers: {
        'Content-Type': exported.contentType,
        'Content-Disposition': `attachment; filename="${exported.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  },
  { querySchema: exportChartQuerySchema },
);

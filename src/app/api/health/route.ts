import { APP_CONFIG } from '@/constants/app';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';

export const runtime = 'nodejs';

export const GET = withApi(
  async (_req, ctx) => {
    return apiSuccess(
      {
        status: 'ok',
        service: APP_CONFIG.SHORT_NAME.toLowerCase(),
        version: APP_CONFIG.VERSION,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      {
        requestId: ctx.requestId,
        durationMs: Date.now() - ctx.startedAt,
      },
    );
  },
  {
    requireAuth: false,
    rateLimit: 'API_NORMAL',
  },
);

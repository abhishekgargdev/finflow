import mongoose from 'mongoose';
import { getEnv } from '@/config/env';
import { APP_CONFIG } from '@/constants/app';
import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { connectToDatabase } from '@/lib/mongoose';
import { getRedisClient } from '@/lib/redis';
import { withApi } from '@/lib/with-api';

export const runtime = 'nodejs';

interface CheckResult {
  status: 'ok' | 'degraded' | 'not_configured';
  latencyMs?: number;
}

/**
 * Readiness probe checking backing infrastructure (MongoDB & optional Upstash Redis)
 * for load balancers, Vercel deployment checks, and uptime monitors.
 */
export const GET = withApi(
  async (_req, ctx) => {
    const env = getEnv();
    const checks: Record<string, CheckResult> = {};
    let ready = true;

    // 1. MongoDB ping
    if (env.MONGODB_URI) {
      const dbStart = Date.now();
      try {
        await connectToDatabase();
        await mongoose.connection.db?.admin().ping();
        checks.mongodb = { status: 'ok', latencyMs: Date.now() - dbStart };
      } catch {
        checks.mongodb = { status: 'degraded', latencyMs: Date.now() - dbStart };
        ready = false;
      }
    } else {
      checks.mongodb = { status: 'not_configured' };
      if (env.NODE_ENV === 'production') {
        ready = false;
      }
    }

    // 2. Upstash Redis ping (optional)
    const redis = getRedisClient();
    if (redis) {
      const redisStart = Date.now();
      try {
        await redis.ping();
        checks.redis = { status: 'ok', latencyMs: Date.now() - redisStart };
      } catch {
        checks.redis = { status: 'degraded', latencyMs: Date.now() - redisStart };
      }
    } else {
      checks.redis = { status: 'not_configured' };
    }

    // 3. Critical production secrets presence
    const secretsReady =
      env.NODE_ENV !== 'production' ||
      Boolean(env.AUTH_SECRET && env.ENCRYPTION_KEY && env.CRON_SECRET);
    checks.secrets = { status: secretsReady ? 'ok' : 'degraded' };
    if (!secretsReady) {
      ready = false;
    }

    return apiSuccess(
      {
        status: ready ? 'ready' : 'degraded',
        version: APP_CONFIG.VERSION,
        checks,
        timestamp: new Date().toISOString(),
      },
      {
        status: ready ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE,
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

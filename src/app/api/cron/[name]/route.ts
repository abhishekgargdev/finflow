import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import '@/lib/jobs/definitions';
import { executeDefinedJob, verifyJobTriggerAuth } from '@/lib/jobs/runner';
import { withApi } from '@/lib/with-api';

const cronParamsSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

async function handleCronTrigger(
  req: NextRequest,
  ctx: { requestId: string; startedAt: number; params: { name: string } },
) {
  const { trigger } = await verifyJobTriggerAuth(req);
  const result = await executeDefinedJob(ctx.params.name, {
    trigger,
    requestId: ctx.requestId,
  });

  return apiSuccess(result, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
}

export const GET = withApi(handleCronTrigger, {
  requireAuth: false,
  verifyOrigin: false,
  rateLimit: false,
  paramsSchema: cronParamsSchema,
});

export const POST = withApi(handleCronTrigger, {
  requireAuth: false,
  verifyOrigin: false,
  rateLimit: false,
  paramsSchema: cronParamsSchema,
});

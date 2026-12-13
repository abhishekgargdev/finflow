import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import '@/lib/jobs/definitions';
import { executeDefinedJob, verifyJobTriggerAuth } from '@/lib/jobs/runner';
import { withApi } from '@/lib/with-api';

const jobParamsSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

async function handleJobTrigger(
  req: NextRequest,
  ctx: { requestId: string; startedAt: number; params: { name: string } },
) {
  const { trigger } = await verifyJobTriggerAuth(req);
  let payload: Record<string, unknown> | undefined;
  if (req.method === 'POST') {
    try {
      const parsed = (await req.json()) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      payload = undefined;
    }
  }

  const result = await executeDefinedJob(ctx.params.name, {
    trigger,
    requestId: ctx.requestId,
    payload,
  });

  return apiSuccess(result, {
    requestId: ctx.requestId,
    durationMs: Date.now() - ctx.startedAt,
  });
}

export const GET = withApi(handleJobTrigger, {
  requireAuth: false,
  verifyOrigin: false,
  rateLimit: false,
  paramsSchema: jobParamsSchema,
});

export const POST = withApi(handleJobTrigger, {
  requireAuth: false,
  verifyOrigin: false,
  rateLimit: false,
  paramsSchema: jobParamsSchema,
});

import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { getBackgroundJobStatus } from '@/lib/jobs/runner';
import { withApi } from '@/lib/with-api';

const statusParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const status = await getBackgroundJobStatus(ctx.workspaceId, ctx.params.id);
    return apiSuccess(status, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    permission: { action: 'read', resource: 'settings' },
    paramsSchema: statusParamsSchema,
  },
);

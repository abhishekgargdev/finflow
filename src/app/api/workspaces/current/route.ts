import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { updateWorkspaceSchema } from '@/modules/workspaces/schema';
import { workspaceService } from '@/modules/workspaces/service';

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const workspace = await workspaceService.getCurrentWorkspace({
      userId: ctx.user.id,
      workspaceId: ctx.workspaceId,
    });

    return apiSuccess(workspace, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    permission: { action: 'read', resource: 'workspace' },
  },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const updated = await workspaceService.updateCurrentWorkspace(
      {
        userId: ctx.user.id,
        workspaceId: ctx.workspaceId,
      },
      ctx.body,
    );

    return apiSuccess(updated, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    permission: { action: 'update', resource: 'workspace' },
    bodySchema: updateWorkspaceSchema,
    idempotent: true,
  },
);

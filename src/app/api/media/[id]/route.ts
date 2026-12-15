import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { mediaIdParamSchema } from '@/modules/media/schema';
import { mediaService } from '@/modules/media/service';

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const asset = await mediaService.getAsset(
      {
        userId: ctx.user.id,
        workspaceId: ctx.workspaceId,
        userRole: ctx.user.role,
      },
      ctx.params.id,
    );

    return apiSuccess(asset, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    permission: { action: 'read', resource: 'media' },
    rateLimit: 'API_NORMAL',
    paramsSchema: mediaIdParamSchema,
  },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const result = await mediaService.delete(
      {
        userId: ctx.user.id,
        workspaceId: ctx.workspaceId,
        userRole: ctx.user.role,
      },
      ctx.params.id,
    );

    return apiSuccess(result, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    permission: { action: 'delete', resource: 'media' },
    rateLimit: 'API_NORMAL',
    paramsSchema: mediaIdParamSchema,
  },
);

import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { deliveryUrlQuerySchema, mediaIdParamSchema } from '@/modules/media/schema';
import { mediaService } from '@/modules/media/service';

export const GET = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const url = await mediaService.getDeliveryUrl(
      {
        userId: ctx.user.id,
        workspaceId: ctx.workspaceId,
        userRole: ctx.user.role,
      },
      ctx.params.id,
      ctx.query,
    );

    return apiSuccess(
      {
        mediaId: ctx.params.id,
        url,
      },
      { requestId: ctx.requestId },
    );
  },
  {
    requireAuth: true,
    permission: { action: 'read', resource: 'media' },
    rateLimit: 'API_NORMAL',
    paramsSchema: mediaIdParamSchema,
    querySchema: deliveryUrlQuerySchema,
  },
);

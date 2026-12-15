import { apiCreated } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { registerMediaUploadSchema } from '@/modules/media/schema';
import { mediaService } from '@/modules/media/service';

export const POST = withApi(
  async (_req, ctx) => {
    if (!ctx.user || !ctx.workspaceId) {
      throw new UnauthorizedError();
    }

    const registered = await mediaService.registerUpload(
      {
        userId: ctx.user.id,
        workspaceId: ctx.workspaceId,
        userRole: ctx.user.role,
      },
      ctx.body,
    );

    return apiCreated(registered, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    permission: { action: 'create', resource: 'media' },
    rateLimit: 'API_NORMAL',
    idempotent: true,
    bodySchema: registerMediaUploadSchema,
  },
);

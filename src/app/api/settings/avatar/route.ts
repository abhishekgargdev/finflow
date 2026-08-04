import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { setAvatarFromMediaSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const POST = withApi(
  async (req, ctx) => {
    const contentType = req.headers.get('content-type') ?? '';
    const workspaceId = ctx.workspaceId ?? ctx.user!.id;

    if (contentType.includes('application/json')) {
      let rawJson: unknown;
      try {
        rawJson = await req.json();
      } catch {
        throw new ValidationError('Invalid JSON request body.');
      }
      const parsed = setAvatarFromMediaSchema.parse(rawJson);
      const data = await settingsService.setAvatarFromMedia(
        ctx.user!.id,
        parsed.mediaId,
        workspaceId,
      );
      return apiSuccess(data, { requestId: ctx.requestId });
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new ValidationError('Upload a valid image file or provide a mediaId.');
    }

    const entry = formData.get('avatar');
    if (!entry || !(entry instanceof File)) {
      throw new ValidationError('Missing avatar image file.');
    }

    const bytes = new Uint8Array(await entry.arrayBuffer());
    const data = await settingsService.uploadAvatar(
      ctx.user!.id,
      {
        fileName: entry.name || 'avatar.png',
        mimeType: entry.type || 'image/png',
        bytes,
      },
      workspaceId,
    );

    return apiSuccess(data, { requestId: ctx.requestId });
  },
  { requireAuth: true, rateLimit: 'AUTH_STRICT' },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const data = await settingsService.removeAvatar(
      ctx.user!.id,
      ctx.workspaceId ?? ctx.user!.id,
    );
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

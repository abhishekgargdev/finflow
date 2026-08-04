import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateSettingsSchema } from '@/modules/settings/schema';
import { settingsService } from '@/modules/settings/server';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await settingsService.getSettings(ctx.user!.id);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    const data = await settingsService.updateSettings(ctx.user!.id, ctx.body);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateSettingsSchema,
  },
);

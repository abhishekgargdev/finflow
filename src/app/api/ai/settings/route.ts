import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { updateAiSettingsSchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

export const GET = withApi(
  async (_req, ctx) => {
    const settings = await advisorService.getAiSettings(ctx.user!.id);
    return apiSuccess(settings, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const PATCH = withApi(
  async (_req, ctx) => {
    const updated = await advisorService.updateAiSettings(ctx.user!.id, ctx.body);
    return apiSuccess(updated, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: updateAiSettingsSchema,
  },
);

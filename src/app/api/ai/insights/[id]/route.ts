import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { dismissInsightSchema } from '@/modules/advisor/schema';
import { advisorService } from '@/modules/advisor/service';

export const PATCH = withApi<
  { dismissed: boolean },
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const id = ctx.params.id;
    if (!id || !/^[a-fA-F0-9]{24}$/.test(id)) {
      throw new ValidationError('Invalid insight ID');
    }
    const updated = await advisorService.dismissInsight(ctx.user!.id, id, ctx.body.dismissed);
    return apiSuccess(updated, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    bodySchema: dismissInsightSchema,
  },
);

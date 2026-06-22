import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { advisorService } from '@/modules/advisor/service';

function assertObjectId(id: string | undefined): string {
  if (!id || !/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new ValidationError('Invalid conversation ID');
  }
  return id;
}

export const GET = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = assertObjectId(ctx.params.id);
    const detail = await advisorService.getConversation(ctx.user!.id, id);
    return apiSuccess(detail, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const DELETE = withApi<unknown, unknown, { id: string }>(
  async (_req, ctx) => {
    const id = assertObjectId(ctx.params.id);
    await advisorService.deleteConversation(ctx.user!.id, id);
    return apiSuccess({ deleted: true, id }, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { mirrorGroupExpenseSchema } from '@/modules/groups/schema';
import { groupsService } from '@/modules/groups/service';

export const POST = withApi<
  ReturnType<typeof mirrorGroupExpenseSchema.parse>,
  unknown,
  { id: string; expenseId: string }
>(
  async (_req, ctx) => {
    const result = await groupsService.mirrorExpenseToPersonal(
      ctx.user!,
      ctx.params.id,
      ctx.params.expenseId,
      ctx.body,
    );
    return apiSuccess(result, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: mirrorGroupExpenseSchema },
);

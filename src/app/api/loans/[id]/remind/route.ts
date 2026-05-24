import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { sendLoanReminderSchema } from '@/modules/loans/schema';
import { loansService } from '@/modules/loans/service';

export const POST = withApi<
  ReturnType<typeof sendLoanReminderSchema.parse>,
  unknown,
  { id: string }
>(
  async (_req, ctx) => {
    const result = await loansService.sendReminder(ctx.user!, ctx.params.id, ctx.body);
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  { bodySchema: sendLoanReminderSchema, rateLimit: 'AUTH_STRICT' },
);

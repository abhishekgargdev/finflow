import type { CurrencyCode } from '@/constants/currencies';
import { apiSuccess } from '@/lib/api-response';
import { withApi } from '@/lib/with-api';
import { evaluateUserReminders } from '@/modules/notifications/reminders';

export const runtime = 'nodejs';

/**
 * GET /api/notifications/reminders
 * Returns a live snapshot of low account balance, budget crossed/threshold, and
 * Google Sheets monthly sync left reminders without dispatching new notifications.
 */
export const GET = withApi(
  async (_req, ctx) => {
    const result = await evaluateUserReminders(ctx.user!.id, {
      currency: ctx.user!.currency as CurrencyCode,
      dispatch: false,
    });
    return apiSuccess(result.snapshot, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

/**
 * POST /api/notifications/reminders
 * Evaluates all 3 reminder rules and dispatches deduplicated notifications for active alerts.
 */
export const POST = withApi(
  async (_req, ctx) => {
    const result = await evaluateUserReminders(ctx.user!.id, {
      currency: ctx.user!.currency as CurrencyCode,
      dispatch: true,
    });
    return apiSuccess(result, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);

import { NextResponse } from 'next/server';
import { NOTIFICATION_LIMITS } from '@/constants/notifications';
import { withApi } from '@/lib/with-api';
import {
  subscribeNotificationEvents,
  type NotificationStreamEvent,
} from '@/modules/notifications/events';
import { notificationService } from '@/modules/notifications/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Server-Sent Events (SSE) stream pushing live unread counts and newly created
 * in-app notifications for the authenticated user.
 */
export const GET = withApi(
  async (req, ctx) => {
    const userId = ctx.user!.id;
    const encoder = new TextEncoder();

    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;

        const safeSend = (eventName: string, data: unknown) => {
          if (closed) return;
          try {
            const chunk = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
            controller.enqueue(encoder.encode(chunk));
          } catch {
            closed = true;
          }
        };

        const safeComment = (comment: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`: ${comment}\n\n`));
          } catch {
            closed = true;
          }
        };

        const teardown = () => {
          if (closed) return;
          closed = true;
          unsubscribe();
          clearInterval(heartbeatTimer);
          clearInterval(syncTimer);
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        };

        cleanup = teardown;
        req.signal.addEventListener('abort', teardown, { once: true });

        const unsubscribe = subscribeNotificationEvents(
          userId,
          (payload: NotificationStreamEvent) => {
            if (payload.event === 'notification') {
              safeSend('notification', {
                notification: payload.notification,
                unreadCount: payload.unreadCount,
              });
            } else {
              safeSend('unread_count', { unreadCount: payload.unreadCount });
            }
          },
        );

        const heartbeatTimer = setInterval(() => {
          safeComment('ping');
        }, NOTIFICATION_LIMITS.SSE_HEARTBEAT_MS);

        // Periodic lightweight sync so multi-instance serverless deployments stay fresh
        const syncTimer = setInterval(async () => {
          if (closed) return;
          try {
            const unreadCount = await notificationService.getUnreadCount(userId);
            safeSend('unread_count', { unreadCount });
          } catch {
            // Skip transient errors during sync tick
          }
        }, NOTIFICATION_LIMITS.SSE_SYNC_INTERVAL_MS);

        try {
          const initialUnread = await notificationService.getUnreadCount(userId);
          safeSend('ready', { unreadCount: initialUnread });
        } catch {
          safeSend('ready', { unreadCount: 0 });
        }
      },
      cancel() {
        cleanup?.();
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  },
  {
    requireAuth: true,
    verifyOrigin: false,
    rateLimit: 'API_NORMAL',
  },
);

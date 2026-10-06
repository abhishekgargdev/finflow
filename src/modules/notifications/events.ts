import { EventEmitter } from 'node:events';
import type { NotificationDTO } from './schema';

export type NotificationStreamEvent =
  | {
      event: 'notification';
      notification: NotificationDTO;
      unreadCount: number;
    }
  | {
      event: 'unread_count';
      unreadCount: number;
    };

const globalForNotificationBus = globalThis as typeof globalThis & {
  __finflowNotificationBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalForNotificationBus.__finflowNotificationBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForNotificationBus.__finflowNotificationBus = emitter;
  }
  return globalForNotificationBus.__finflowNotificationBus;
}

const channelName = (userId: string) => `notif:${userId}`;

/**
 * Emits a real-time notification update to any active SSE connections for the user.
 */
export function publishNotificationEvent(
  userId: string,
  payload: NotificationStreamEvent,
): void {
  getBus().emit(channelName(userId), payload);
}

/**
 * Subscribes a listener to real-time notification events for a single userId.
 */
export function subscribeNotificationEvents(
  userId: string,
  listener: (payload: NotificationStreamEvent) => void,
): () => void {
  const bus = getBus();
  const key = channelName(userId);
  bus.on(key, listener);
  return () => {
    bus.off(key, listener);
  };
}

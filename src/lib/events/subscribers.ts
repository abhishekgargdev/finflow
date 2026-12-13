import { CACHE_KEYS } from '@/constants/cache';
import { logger } from '@/lib/logger';
import { bumpCacheVersion, cacheDelete } from '@/lib/redis';
import type {
  DomainEventEnvelope,
  DomainEventName,
  DomainEventSubscriber,
} from '@/lib/events/types';

type RegisterFn = <TEvent extends DomainEventName>(
  eventName: TEvent | '*',
  subscriber: DomainEventSubscriber<TEvent>,
  subscriberId?: string,
) => () => void;

function extractActorIds(payload: Record<string, unknown>): {
  userId?: string;
  workspaceId?: string;
} {
  return {
    userId: typeof payload.userId === 'string' ? payload.userId : undefined,
    workspaceId: typeof payload.workspaceId === 'string' ? payload.workspaceId : undefined,
  };
}

/**
 * Registers FinFlow's built-in domain event subscribers for cache invalidation,
 * insights cache version bumping, structured audit logging, and notifications.
 */
export function registerDefaultEventSubscribers(subscribe: RegisterFn): void {
  // 1. Cache invalidation subscriber
  subscribe(
    '*',
    async (event: DomainEventEnvelope) => {
      const { userId, workspaceId } = extractActorIds(
        event.payload as unknown as Record<string, unknown>,
      );

      if (!userId && !workspaceId) return;

      const keysToDelete: string[] = [];
      if (userId) {
        keysToDelete.push(
          CACHE_KEYS.DASHBOARD_SUMMARY(userId),
          CACHE_KEYS.ACCOUNT_BALANCES(userId),
          CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId),
          CACHE_KEYS.USER_ACTIVE_WORKSPACE(userId),
        );
      }
      if (workspaceId) {
        keysToDelete.push(CACHE_KEYS.WORKSPACE_DETAIL(workspaceId));
      }

      if (keysToDelete.length > 0) {
        await cacheDelete(...keysToDelete);
      }
    },
    'core-cache-invalidation',
  );

  // 2. Insights Studio cache-version bump subscriber
  subscribe(
    '*',
    async (event: DomainEventEnvelope) => {
      const { userId } = extractActorIds(event.payload as unknown as Record<string, unknown>);
      if (!userId) return;

      if (
        event.name.startsWith('transaction.') ||
        event.name === 'transfer.created' ||
        event.name === 'holding.updated' ||
        event.name === 'loan.payment.recorded' ||
        event.name === 'import.completed'
      ) {
        await bumpCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, 'all'));
      }
    },
    'core-insights-invalidator',
  );

  // 3. Structured audit-trail subscriber (no PII logged)
  subscribe(
    '*',
    (event: DomainEventEnvelope) => {
      const { workspaceId } = extractActorIds(event.payload as unknown as Record<string, unknown>);
      logger.info('Domain event emitted', {
        metric: 'domain.event',
        eventName: event.name,
        eventId: event.eventId,
        workspaceId: workspaceId ?? 'global',
        correlationId: event.correlationId ?? 'none',
      });
    },
    'core-audit-subscriber',
  );

  // 4. Budget threshold notification trigger
  subscribe(
    'budget.threshold.crossed',
    async (event) => {
      logger.info('Budget threshold notification queued', {
        workspaceId: event.payload.workspaceId,
        budgetId: event.payload.budgetId,
        utilizationPct: event.payload.utilizationPct,
      });
    },
    'core-notifications-subscriber',
  );
}

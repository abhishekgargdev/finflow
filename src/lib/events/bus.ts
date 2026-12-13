import { logger } from '@/lib/logger';
import { getRequestContext } from '@/lib/request-context';
import {
  claimPendingOutboxBatch,
  enqueueOutboxEvent,
  markOutboxCompleted,
  markOutboxFailed,
} from '@/lib/events/outbox';
import { registerDefaultEventSubscribers } from '@/lib/events/subscribers';
import type {
  DomainEventEnvelope,
  DomainEventName,
  DomainEventPayloads,
  DomainEventSubscriber,
} from '@/lib/events/types';

type SubscriberEntry = {
  id: string;
  fn: (event: DomainEventEnvelope) => Promise<void> | void;
};

const subscriberRegistry = new Map<DomainEventName | '*', SubscriberEntry[]>();
let subscribersInitialized = false;

function ensureSubscribersInitialized(): void {
  if (subscribersInitialized) return;
  subscribersInitialized = true;
  registerDefaultEventSubscribers(subscribeDomainEvent);
}

/**
 * Registers a typed subscriber for a single domain event or wildcard ('*') stream.
 */
export function subscribeDomainEvent<TEvent extends DomainEventName>(
  eventName: TEvent | '*',
  subscriber: DomainEventSubscriber<TEvent>,
  subscriberId = `sub-${crypto.randomUUID().slice(0, 8)}`,
): () => void {
  const list = subscriberRegistry.get(eventName) ?? [];
  const wrapped: SubscriberEntry = {
    id: subscriberId,
    fn: subscriber as (event: DomainEventEnvelope) => Promise<void> | void,
  };
  list.push(wrapped);
  subscriberRegistry.set(eventName, list);

  return () => {
    const current = subscriberRegistry.get(eventName);
    if (!current) return;
    subscriberRegistry.set(
      eventName,
      current.filter((entry) => entry.id !== subscriberId),
    );
  };
}

async function dispatchToSubscribers<TEvent extends DomainEventName>(
  envelope: DomainEventEnvelope<TEvent>,
): Promise<void> {
  ensureSubscribersInitialized();

  const exact = subscriberRegistry.get(envelope.name) ?? [];
  const wildcard = subscriberRegistry.get('*') ?? [];
  const all = [...exact, ...wildcard];

  for (const entry of all) {
    try {
      await entry.fn(envelope as DomainEventEnvelope);
    } catch (error) {
      logger.warn('Domain event subscriber failed', {
        eventName: envelope.name,
        eventId: envelope.eventId,
        subscriberId: entry.id,
        error,
      });
    }
  }
}

export interface EmitDomainEventOptions {
  /** Persist in MongoDB Outbox before in-process dispatch for crash resilience. */
  durable?: boolean;
  correlationId?: string;
}

/**
 * Emits a typed domain event to all registered in-process subscribers, optionally
 * persisting a durable outbox copy first.
 */
export async function emitDomainEvent<TEvent extends DomainEventName>(
  name: TEvent,
  payload: DomainEventPayloads[TEvent],
  options: EmitDomainEventOptions = {},
): Promise<DomainEventEnvelope<TEvent>> {
  const ctx = getRequestContext();
  const envelope: DomainEventEnvelope<TEvent> = {
    eventId: crypto.randomUUID(),
    name,
    payload,
    occurredAt: new Date().toISOString(),
    correlationId: options.correlationId ?? ctx?.requestId,
  };

  if (options.durable) {
    const outboxDoc = await enqueueOutboxEvent(envelope);
    try {
      await dispatchToSubscribers(envelope);
      await markOutboxCompleted(String(outboxDoc._id));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Outbox dispatch failure';
      await markOutboxFailed(outboxDoc, msg);
    }
    return envelope;
  }

  await dispatchToSubscribers(envelope);
  return envelope;
}

/**
 * Replays pending outbox events left behind by crashed or timed-out invocations.
 */
export async function drainOutboxEvents(limit = 50): Promise<{
  processed: number;
  failed: number;
}> {
  const batch = await claimPendingOutboxBatch(limit);
  let processed = 0;
  let failed = 0;

  for (const item of batch) {
    try {
      const envelope: DomainEventEnvelope = {
        eventId: item.eventId,
        name: item.name,
        payload: item.payload as unknown as DomainEventPayloads[DomainEventName],
        occurredAt: item.createdAt ? new Date(item.createdAt).toISOString() : new Date().toISOString(),
        correlationId: item.correlationId ?? undefined,
      };
      await dispatchToSubscribers(envelope);
      await markOutboxCompleted(String(item._id));
      processed += 1;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Outbox replay failure';
      await markOutboxFailed(item, msg);
      failed += 1;
    }
  }

  return { processed, failed };
}

export function clearDomainEventSubscribersForTests(): void {
  subscriberRegistry.clear();
  subscribersInitialized = false;
}

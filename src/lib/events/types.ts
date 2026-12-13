export const DOMAIN_EVENT_NAMES = [
  'transaction.created',
  'transaction.updated',
  'transaction.deleted',
  'transfer.created',
  'loan.payment.recorded',
  'holding.updated',
  'budget.threshold.crossed',
  'import.completed',
  'workspace.updated',
  'fx.rates.updated',
  'account.balance.changed',
  'media.uploaded',
  'media.deleted',
] as const;

export type DomainEventName = (typeof DOMAIN_EVENT_NAMES)[number];

export interface DomainEventPayloads {
  'transaction.created': {
    workspaceId: string;
    userId: string;
    transactionId: string;
    kind: string;
    amountMinor: number;
    currency: string;
    accountId?: string;
    categoryId?: string;
  };
  'transaction.updated': {
    workspaceId: string;
    userId: string;
    transactionId: string;
    kind: string;
    previousAmountMinor?: number;
    amountMinor: number;
    currency: string;
  };
  'transaction.deleted': {
    workspaceId: string;
    userId: string;
    transactionId: string;
    kind: string;
    amountMinor: number;
  };
  'transfer.created': {
    workspaceId: string;
    userId: string;
    transferId: string;
    fromAccountId: string;
    toAccountId: string;
    amountMinor: number;
    currency: string;
  };
  'loan.payment.recorded': {
    workspaceId: string;
    userId: string;
    loanId: string;
    paymentId: string;
    principalMinor: number;
    interestMinor: number;
    currency: string;
  };
  'holding.updated': {
    workspaceId: string;
    userId: string;
    holdingId: string;
    symbol: string;
    quantity: number;
  };
  'budget.threshold.crossed': {
    workspaceId: string;
    userId: string;
    budgetId: string;
    categoryName: string;
    utilizationPct: number;
    thresholdPct: number;
  };
  'import.completed': {
    workspaceId: string;
    userId: string;
    jobId: string;
    importedCount: number;
    skippedCount: number;
  };
  'workspace.updated': {
    workspaceId: string;
    userId: string;
    previousBaseCurrency: string;
    newBaseCurrency: string;
    changedFields: string[];
  };
  'fx.rates.updated': {
    baseCurrency: string;
    dateKey: string;
    quotesCount: number;
    source: string;
  };
  'account.balance.changed': {
    workspaceId: string;
    userId: string;
    accountId: string;
    newBalanceMinor: number;
    currency: string;
  };
  'media.uploaded': {
    workspaceId: string;
    userId: string;
    mediaId: string;
    kind: string;
    bytes: number;
    publicId: string;
  };
  'media.deleted': {
    workspaceId: string;
    userId: string;
    mediaId: string;
    kind: string;
    publicId: string;
  };
}

export interface DomainEventEnvelope<TEvent extends DomainEventName = DomainEventName> {
  eventId: string;
  name: TEvent;
  payload: DomainEventPayloads[TEvent];
  occurredAt: string;
  correlationId?: string;
}

export type DomainEventSubscriber<TEvent extends DomainEventName = DomainEventName> = (
  event: DomainEventEnvelope<TEvent>,
) => Promise<void> | void;

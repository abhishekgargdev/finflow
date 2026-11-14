'use client';

import { ArrowRight, Clock, History, Monitor, ShieldCheck } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Drawer } from '@/components/ui/drawer';
import { ListItemSkeleton } from '@/components/ui/skeleton';
import {
  AUDIT_ACTION_META,
  AUDIT_ENTITY_LABELS,
  type AuditEntityType,
} from '@/constants/activity';
import { cn } from '@/lib/utils';
import { summarizeUserAgent } from '@/modules/activity/calculations';
import { useRecordHistoryQuery } from '@/modules/activity/hooks';

export interface RecordHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  entity: AuditEntityType | null;
  entityId: string | null;
  title?: string;
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Reusable per-record audit history drawer showing chronological field-level
 * before -> after diffs, hashed IP fingerprint, and device summary.
 */
export function RecordHistoryDrawer({
  open,
  onClose,
  entity,
  entityId,
  title,
}: RecordHistoryDrawerProps) {
  const historyQuery = useRecordHistoryQuery(entity, entityId, open);
  const entityName = entity ? AUDIT_ENTITY_LABELS[entity] : 'Record';
  const heading = title || historyQuery.data?.entityLabel || `${entityName} History`;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={heading}
      description={entityId ? `${entityName} · Record ID ${entityId.slice(-8)}` : undefined}
    >
      {historyQuery.isLoading ? (
        <div className="space-y-3">
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
        </div>
      ) : historyQuery.isError ? (
        <ErrorState
          title="Could not load record history"
          message={historyQuery.error?.message || 'Unable to retrieve audit entries.'}
          onRetry={() => void historyQuery.refetch()}
        />
      ) : !historyQuery.data || historyQuery.data.items.length === 0 ? (
        <EmptyState
          illustration="activityLog"
          illustrationTone="info"
          title="No history recorded yet"
          description="Future creates, edits, deletions, and restores for this record will appear here."
        />
      ) : (
        <ol className="space-y-5">
          {historyQuery.data.items.map((event) => {
            const actionMeta = AUDIT_ACTION_META[event.action];
            return (
              <li
                key={event.id}
                className="pb-5 border-b border-line last:border-b-0 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={cn('text-sm font-semibold', actionMeta.toneClass)}>
                      {actionMeta.label}
                    </p>
                    <p className="text-xs text-fg-muted mt-0.5 flex items-center gap-1.5">
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">{formatTimestamp(event.createdAt)}</span>
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-fg-muted space-y-0.5 shrink-0">
                    <p className="inline-flex items-center gap-1">
                      <Monitor className="h-3 w-3" aria-hidden="true" />
                      <span>{summarizeUserAgent(event.userAgent)}</span>
                    </p>
                    <p className="flex items-center justify-end gap-1 font-mono">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      <span>IP #{event.ipHash.slice(0, 8)}</span>
                    </p>
                  </div>
                </div>

                {event.changes.length > 0 ? (
                  <div className="rounded-xl bg-surface-subtle/70 border border-line divide-y divide-line overflow-hidden">
                    {event.changes.map((diff) => (
                      <div
                        key={`${event.id}-${diff.field}`}
                        className="px-3 py-2 text-xs grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-1 sm:gap-3 items-baseline"
                      >
                        <span className="font-medium text-fg-secondary truncate">{diff.label}</span>
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0 font-mono text-[11px] tabular-nums">
                          {diff.before !== null ? (
                            <span className="text-loss/90 line-through break-all">
                              {diff.before}
                            </span>
                          ) : (
                            <span className="text-fg-muted italic">empty</span>
                          )}
                          <ArrowRight className="h-3 w-3 text-fg-muted shrink-0" aria-hidden="true" />
                          {diff.after !== null ? (
                            <span className="text-gain break-all">{diff.after}</span>
                          ) : (
                            <span className="text-fg-muted italic">cleared</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-fg-muted">No field-level diff recorded for this event.</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Drawer>
  );
}

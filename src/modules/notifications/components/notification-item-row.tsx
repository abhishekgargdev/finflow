'use client';

import { ArrowUpRight, Check, MailOpen, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { NOTIFICATION_TYPE_META } from '@/constants/notifications';
import { cn } from '@/lib/utils';
import { formatRelativeNotificationTime } from '../calculations';
import type { NotificationDTO } from '../schema';
import {
  NotificationTypeIcon,
  SEVERITY_LABEL,
  SEVERITY_TEXT_CLASS,
  SeverityInlineIcon,
} from './notification-icon';

export interface NotificationItemRowProps {
  notification: NotificationDTO;
  onToggleRead: (id: string, read: boolean) => void;
  onDelete: (id: string) => void;
  busy?: boolean;
}

export function NotificationItemRow({
  notification,
  onToggleRead,
  onDelete,
  busy = false,
}: NotificationItemRowProps) {
  const isUnread = !notification.readAt;
  const meta = NOTIFICATION_TYPE_META[notification.type];
  const relativeTime = formatRelativeNotificationTime(notification.createdAt);

  return (
    <div
      className={cn(
        'group flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-4 py-4 transition-colors',
        isUnread ? 'bg-accent-soft/20' : 'hover:bg-surface-subtle/60',
      )}
    >
      <div className="flex items-start gap-3.5 min-w-0 flex-1">
        <NotificationTypeIcon type={notification.type} severity={notification.severity} />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start gap-2">
            <p
              className={cn(
                'text-sm leading-snug',
                isUnread ? 'font-semibold text-fg' : 'font-medium text-fg-secondary',
              )}
            >
              {notification.title}
            </p>
            {isUnread ? (
              <span
                className="mt-1.5 h-2 w-2 rounded-full bg-accent shrink-0"
                aria-label="Unread"
              />
            ) : null}
          </div>

          <p className="text-xs sm:text-sm text-fg-muted leading-relaxed">
            {notification.body}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs text-fg-subtle">
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium',
                SEVERITY_TEXT_CLASS[notification.severity],
              )}
            >
              <SeverityInlineIcon severity={notification.severity} />
              {SEVERITY_LABEL[notification.severity]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{meta.label}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={notification.createdAt} className="tabular-nums">
              {relativeTime}
            </time>
            {notification.channels.email === 'batched' ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Queued for daily digest</span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
        {notification.link ? (
          <Link
            href={notification.link}
            onClick={() => {
              if (isUnread) onToggleRead(notification.id, true);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 h-9 text-xs font-medium text-accent hover:bg-accent-soft transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Open
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}

        <button
          type="button"
          disabled={busy}
          onClick={() => onToggleRead(notification.id, isUnread)}
          aria-label={isUnread ? 'Mark as read' : 'Mark as unread'}
          title={isUnread ? 'Mark as read' : 'Mark as unread'}
          className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {isUnread ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <MailOpen className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onDelete(notification.id)}
          aria-label="Delete notification"
          title="Delete notification"
          className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss/10 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

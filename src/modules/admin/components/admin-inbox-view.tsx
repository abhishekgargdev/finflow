'use client';

import { CheckCircle2, Inbox, Mail, MessageSquare, RefreshCw, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useAdminInboxQuery,
  useReplyInboxMutation,
  useUpdateInboxStatusMutation,
} from '@/modules/admin/hooks';
import type { AdminInboxItemDTO } from '@/modules/admin/schema';

export function AdminInboxView() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminInboxQuery();
  const statusMutation = useUpdateInboxStatusMutation();
  const replyMutation = useReplyInboxMutation();

  const [selected, setSelected] = useState<AdminInboxItemDTO | null>(null);
  const [replySubject, setReplySubject] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [markResolved, setMarkResolved] = useState(true);

  const openItem = (item: AdminInboxItemDTO) => {
    setSelected(item);
    setReplySubject(item.subject.startsWith('Re:') ? item.subject : `Re: ${item.subject}`);
    setReplyMessage('');
    setMarkResolved(true);
  };

  const columns: DataTableColumn<AdminInboxItemDTO>[] = useMemo(
    () => [
      {
        id: 'sender',
        header: 'Sender & Message',
        sortValue: (row) => row.senderName.toLowerCase(),
        accessor: (row) => (
          <div className="max-w-md min-w-0">
            <p className="truncate font-medium text-fg">{row.subject}</p>
            <p className="truncate text-xs text-fg-muted">
              {row.senderName} ({row.senderEmail}) ·{' '}
              {row.kind === 'contact' ? 'Contact' : `Feedback (${row.subType ?? 'note'})`}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        sortValue: (row) => row.status,
        accessor: (row) => {
          const closed = row.status === 'resolved' || row.status === 'replied';
          return (
            <span
              className={
                closed ? 'text-xs font-semibold text-gain' : 'text-xs font-semibold text-amber-400'
              }
            >
              {row.status}
            </span>
          );
        },
      },
      {
        id: 'createdAt',
        header: 'Received',
        align: 'right',
        sortValue: (row) => new Date(row.createdAt).getTime(),
        accessor: (row) => (
          <span className="text-xs text-fg-muted tabular-nums">
            {new Date(row.createdAt).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        hideOnMobileCard: true,
        accessor: (row) => (
          <div className="inline-flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => openItem(row)}>
              Open &amp; Reply
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const handleSendReply = async () => {
    if (!selected || replySubject.trim().length < 3 || replyMessage.trim().length < 5) return;
    await replyMutation.mutateAsync({
      kind: selected.kind,
      id: selected.id,
      subject: replySubject.trim(),
      message: replyMessage.trim(),
      markResolved,
    });
    setSelected(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contact & Feedback Inbox"
        description="Triage public contact messages and in-app feedback, reply directly by email, and mark threads resolved."
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={isFetching}
            onClick={() => void refetch()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Open Threads"
            value={data.stats.openCount}
            format="number"
            icon={<Inbox className="h-4 w-4" />}
          />
          <StatCard
            label="Contact Messages"
            value={data.stats.contactCount}
            format="number"
            icon={<Mail className="h-4 w-4" />}
          />
          <StatCard
            label="In-App Feedback"
            value={data.stats.feedbackCount}
            format="number"
            icon={<MessageSquare className="h-4 w-4" />}
          />
          <StatCard
            label="Resolved / Replied"
            value={data.stats.resolvedCount}
            format="number"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
        </div>
      )}

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        rowKey={(row) => `${row.kind}:${row.id}`}
        loading={isLoading}
        error={isError ? (error instanceof Error ? error.message : 'Unable to load inbox') : null}
        onRetry={() => void refetch()}
        searchPlaceholder="Search sender, subject, or message..."
        searchPredicate={(row, q) =>
          row.senderName.toLowerCase().includes(q) ||
          row.senderEmail.toLowerCase().includes(q) ||
          row.subject.toLowerCase().includes(q) ||
          row.message.toLowerCase().includes(q)
        }
        filterOptions={[
          { value: 'all', label: 'All' },
          { value: 'open', label: 'Open' },
          { value: 'contact', label: 'Contact' },
          { value: 'feedback', label: 'Feedback' },
          { value: 'closed', label: 'Resolved' },
        ]}
        filterPredicate={(row, filter) => {
          if (filter === 'open') return row.status !== 'resolved' && row.status !== 'replied';
          if (filter === 'closed') return row.status === 'resolved' || row.status === 'replied';
          if (filter === 'contact' || filter === 'feedback') return row.kind === filter;
          return true;
        }}
        emptyTitle="Inbox is clear"
        emptyDescription="New contact form messages and in-app feedback submissions will appear here."
        mobileCardTitle={(row) => row.subject}
        mobileCardSubtitle={(row) => `${row.senderName} · ${row.kind} · ${row.status}`}
        mobileCardRight={(row) => (
          <Button size="sm" variant="secondary" onClick={() => openItem(row)}>
            Open
          </Button>
        )}
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        size="lg"
        title={selected?.subject ?? 'Message'}
        description={
          selected
            ? `${selected.senderName} <${selected.senderEmail}> · ${selected.kind}${selected.currentPage ? ` · ${selected.currentPage}` : ''}${selected.appVersion ? ` · v${selected.appVersion}` : ''}`
            : undefined
        }
        footer={
          selected ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                loading={statusMutation.isPending}
                onClick={async () => {
                  await statusMutation.mutateAsync({
                    kind: selected.kind,
                    id: selected.id,
                    status: 'resolved',
                  });
                  setSelected(null);
                }}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              >
                Mark Resolved
              </Button>
              <Button
                size="sm"
                loading={replyMutation.isPending}
                disabled={replySubject.trim().length < 3 || replyMessage.trim().length < 5}
                onClick={() => void handleSendReply()}
                leftIcon={<Send className="h-3.5 w-3.5" />}
              >
                Send Email Reply
              </Button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-line bg-surface-subtle p-4 text-sm leading-relaxed whitespace-pre-wrap text-fg">
              {selected.message}
            </div>

            <div className="space-y-3 border-t border-line pt-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="inbox-reply-subject"
                  className="block text-xs font-medium text-fg-secondary"
                >
                  Reply Subject
                </label>
                <Input
                  id="inbox-reply-subject"
                  value={replySubject}
                  onChange={(e) => setReplySubject(e.target.value)}
                  disabled={replyMutation.isPending}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="inbox-reply-body"
                  className="block text-xs font-medium text-fg-secondary"
                >
                  Email Reply Body
                </label>
                <Textarea
                  id="inbox-reply-body"
                  rows={5}
                  placeholder="Write a helpful response..."
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  disabled={replyMutation.isPending}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-secondary">
                <input
                  type="checkbox"
                  checked={markResolved}
                  onChange={(e) => setMarkResolved(e.target.checked)}
                  className="rounded accent-accent"
                />
                Automatically mark as resolved / replied after sending
              </label>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

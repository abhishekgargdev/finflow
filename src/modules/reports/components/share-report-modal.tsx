'use client';

import { Check, Copy, Link2, ShieldOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ReportType } from '@/constants/reports';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import {
  useCreateShareLinkMutation,
  useReportShareLinksQuery,
  useRevokeShareLinkMutation,
} from '../hooks';
import type { ReportConfigInput } from '../schema';

export interface ShareReportModalProps {
  open: boolean;
  onClose: () => void;
  reportType: ReportType;
  reportTitle: string;
  savedReportId: string | null;
  config: ReportConfigInput;
}

const EXPIRY_OPTIONS = [
  { hours: 24, label: '24 hours' },
  { hours: 72, label: '3 days (default)' },
  { hours: 24 * 7, label: '7 days' },
  { hours: 24 * 30, label: '30 days' },
] as const;

export function ShareReportModal({
  open,
  onClose,
  reportType,
  reportTitle,
  savedReportId,
  config,
}: ShareReportModalProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState(reportTitle);
  const [expiresInHours, setExpiresInHours] = useState<number>(72);
  const [latestUrl, setLatestUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs] = useState<number>(() => Date.now());

  const { data: links = [], isLoading } = useReportShareLinksQuery();
  const createMutation = useCreateShareLinkMutation();
  const revokeMutation = useRevokeShareLinkMutation();

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const created = await createMutation.mutateAsync({
      title: title.trim() || reportTitle,
      reportType,
      savedReportId: savedReportId ?? undefined,
      config,
      expiresInHours,
    });
    setLatestUrl(created.shareUrl);
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({ variant: 'success', title: 'Share link copied to clipboard' });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: 'error', title: 'Could not copy to clipboard' });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share Read-Only Report Link"
      description="Create an expiring HMAC-signed read-only link for an accountant, partner, or advisor."
      size="lg"
    >
      <div className="space-y-5">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-muted">Shared View Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                disabled={createMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-muted">Link Expiration</label>
              <select
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                disabled={createMutation.isPending}
                className="w-full h-11 rounded-xl border border-line bg-surface-subtle/60 px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.hours} value={opt.hours}>
                    Expires in {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={createMutation.isPending}
              leftIcon={<Link2 className="h-4 w-4" />}
            >
              Generate Signed Link
            </Button>
          </div>
        </form>

        {latestUrl ? (
          <div className="rounded-xl border border-accent/40 bg-accent/5 p-3.5 space-y-2">
            <p className="text-xs font-semibold text-fg">
              Copy this link now — full signed tokens are shown only once on creation.
            </p>
            <div className="flex items-center gap-2">
              <Input value={latestUrl} readOnly className="text-xs font-mono" />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopy(latestUrl)}
                leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="pt-4 border-t border-line space-y-2.5">
          <h3 className="text-xs font-semibold text-fg">Recent Share Links</h3>
          {isLoading ? (
            <p className="text-xs text-fg-muted">Loading share links…</p>
          ) : links.length === 0 ? (
            <p className="text-xs text-fg-muted">No share links generated yet.</p>
          ) : (
            <div className="space-y-2">
              {links.map((link) => {
                const isExpired = new Date(link.expiresAt).getTime() <= nowMs;
                const isRevoked = Boolean(link.revokedAt);
                const statusLabel = isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active';
                return (
                  <div
                    key={link.id}
                    className="rounded-xl border border-line bg-surface-subtle/40 px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-fg truncate">{link.title}</p>
                      <p className="text-[11px] text-fg-muted mt-0.5 tabular-nums">
                        {statusLabel} · {link.viewCount} views · Expires{' '}
                        {new Date(link.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                    {!isRevoked && !isExpired ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<ShieldOff className="h-3.5 w-3.5 text-loss" />}
                        onClick={() => revokeMutation.mutate(link.id)}
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

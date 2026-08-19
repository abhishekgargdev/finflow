'use client';

import {
  CalendarClock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Image as ImageIcon,
  Link2,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DOCUMENT_LINKED_ENTITY_LABELS,
  DOCUMENT_TYPE_META,
  type DocumentAllowedMimeType,
} from '@/constants/documents';
import { cn } from '@/lib/utils';
import { useSignedDocumentUrlMutation } from '../hooks';
import type { DocumentDTO } from '../schema';
import {
  formatFileSize,
  formatShortDate,
  getDocumentMimeShortLabel,
  getExpiryLabel,
} from './document-utils';

function DocumentMimeIcon({
  mimeType,
  className,
}: {
  mimeType: DocumentAllowedMimeType;
  className?: string;
}) {
  if (mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/webp') {
    return <ImageIcon className={className} aria-hidden="true" />;
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return <FileSpreadsheet className={className} aria-hidden="true" />;
  }
  return <FileText className={className} aria-hidden="true" />;
}

export interface DocumentPreviewDrawerProps {
  document: DocumentDTO | null;
  onClose: () => void;
  onEdit: (doc: DocumentDTO) => void;
  onDelete: (doc: DocumentDTO) => void;
}

export function DocumentPreviewDrawer({
  document: doc,
  onClose,
  onEdit,
  onDelete,
}: DocumentPreviewDrawerProps) {
  const [previewState, setPreviewState] = useState<{
    docId: string;
    url: string | null;
    error: string | null;
  } | null>(null);
  const { mutateAsync: requestSignedUrl, isPending: isSigning } = useSignedDocumentUrlMutation();

  const docId = doc?.id ?? null;
  const isInlinePreviewable = doc?.file.inlinePreviewable ?? false;

  useEffect(() => {
    if (!docId || !isInlinePreviewable) {
      return;
    }

    let cancelled = false;
    requestSignedUrl({ id: docId, disposition: 'inline' })
      .then((signed) => {
        if (!cancelled) {
          setPreviewState({ docId, url: signed.url, error: null });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreviewState({
            docId,
            url: null,
            error: err instanceof Error ? err.message : 'Unable to load preview',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [docId, isInlinePreviewable, requestSignedUrl]);

  const previewUrl = docId && previewState?.docId === docId ? previewState.url : null;
  const previewError = docId && previewState?.docId === docId ? previewState.error : null;

  const handleDownload = async () => {
    if (!doc) return;
    const signed = await requestSignedUrl({ id: doc.id, disposition: 'attachment' });
    const link = window.document.createElement('a');
    link.href = signed.url;
    link.download = signed.fileName;
    link.rel = 'noopener noreferrer';
    window.document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (!doc) {
    return <Drawer open={false} onClose={onClose}>{null}</Drawer>;
  }

  const expiryInfo = getExpiryLabel(doc);
  const isPdf = doc.file.mimeType === 'application/pdf';
  const isImage =
    doc.file.mimeType === 'image/jpeg' ||
    doc.file.mimeType === 'image/png' ||
    doc.file.mimeType === 'image/webp';

  return (
    <Drawer
      open={Boolean(doc)}
      onClose={onClose}
      title={doc.title}
      description={`${DOCUMENT_TYPE_META[doc.type].label} · ${formatFileSize(doc.file.size)}`}
      className="md:max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onEdit(doc)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit / Replace
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(doc)}
              className="text-loss hover:text-loss"
              leftIcon={<Trash2 className="h-4 w-4" />}
            >
              Delete
            </Button>
          </div>
          <Button
            size="sm"
            onClick={handleDownload}
            loading={isSigning}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Signed Download
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="rounded-xl border border-line bg-surface-subtle/60 overflow-hidden">
          {isInlinePreviewable ? (
            previewError ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <FileWarning className="h-8 w-8 text-loss mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-fg">Preview unavailable</p>
                <p className="text-xs text-fg-muted mt-1">{previewError}</p>
              </div>
            ) : !previewUrl ? (
              <div className="p-4">
                <Skeleton className="h-[380px] w-full rounded-lg" />
              </div>
            ) : isPdf ? (
              <iframe
                src={previewUrl}
                title={doc.title}
                className="w-full h-[460px] bg-white"
              />
            ) : isImage ? (
              <div className="flex items-center justify-center bg-surface p-3 max-h-[460px] overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={doc.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[430px] w-auto object-contain rounded-lg"
                />
              </div>
            ) : null
          ) : (
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              <div className="h-12 w-12 rounded-xl bg-surface text-fg-muted flex items-center justify-center mb-3">
                <DocumentMimeIcon mimeType={doc.file.mimeType} className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-fg">{doc.file.name}</p>
              <p className="text-xs text-fg-muted mt-1 max-w-sm">
                {getDocumentMimeShortLabel(doc.file.mimeType)} files download directly via a
                time-limited signed URL for security.
              </p>
            </div>
          )}
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-line pt-5">
          <div>
            <dt className="text-xs text-fg-muted">File Name</dt>
            <dd className="mt-0.5 text-fg font-medium break-all">{doc.file.name}</dd>
          </div>

          <div>
            <dt className="text-xs text-fg-muted">Format & Size</dt>
            <dd className="mt-0.5 text-fg tabular-nums">
              {getDocumentMimeShortLabel(doc.file.mimeType)} · {formatFileSize(doc.file.size)}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-fg-muted">Expiry / Renewal</dt>
            <dd className="mt-0.5 flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
              {expiryInfo ? (
                <span className={cn('font-medium', expiryInfo.toneClass)}>
                  {expiryInfo.text} ({formatShortDate(doc.expiryDate)})
                </span>
              ) : (
                <span className="text-fg-muted">No expiry set</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-fg-muted">Uploaded</dt>
            <dd className="mt-0.5 text-fg tabular-nums">{formatShortDate(doc.createdAt)}</dd>
          </div>

          {doc.linkedEntity ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-fg-muted">Linked Record</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 text-fg">
                <Link2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>
                  {DOCUMENT_LINKED_ENTITY_LABELS[doc.linkedEntity.type]} ·{' '}
                  <span className="font-mono text-xs text-fg-muted">{doc.linkedEntity.id}</span>
                </span>
              </dd>
            </div>
          ) : null}

          {doc.tags.length > 0 ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-fg-muted">Tags</dt>
              <dd className="mt-1 text-xs text-fg-muted">
                {doc.tags.map((tag) => `#${tag}`).join('  ·  ')}
              </dd>
            </div>
          ) : null}

          {doc.notes ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-fg-muted">Notes</dt>
              <dd className="mt-1 text-sm text-fg whitespace-pre-wrap leading-relaxed">
                {doc.notes}
              </dd>
            </div>
          ) : null}
        </dl>

        {previewUrl && isInlinePreviewable ? (
          <div className="flex justify-end">
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
            >
              Open full preview in new tab
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}

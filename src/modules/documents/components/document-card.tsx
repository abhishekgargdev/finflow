'use client';

import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Pencil,
  Trash2,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  DOCUMENT_LINKED_ENTITY_LABELS,
  DOCUMENT_TYPE_META,
  type DocumentAllowedMimeType,
} from '@/constants/documents';
import { cn } from '@/lib/utils';
import type { DocumentDTO } from '../schema';
import { formatFileSize, formatShortDate, getExpiryLabel } from './document-utils';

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

export interface DocumentItemProps {
  document: DocumentDTO;
  viewMode: 'grid' | 'list';
  index: number;
  onPreview: (doc: DocumentDTO) => void;
  onDownload: (doc: DocumentDTO) => void;
  onEdit: (doc: DocumentDTO) => void;
  onDelete: (doc: DocumentDTO) => void;
}

export function DocumentItem({
  document: doc,
  viewMode,
  index,
  onPreview,
  onDownload,
  onEdit,
  onDelete,
}: DocumentItemProps) {
  const prefersReducedMotion = useReducedMotion();
  const expiryInfo = getExpiryLabel(doc);
  const typeLabel = DOCUMENT_TYPE_META[doc.type].shortLabel;

  const motionProps = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.2, delay: Math.min(index * 0.03, 0.25) },
      };

  if (viewMode === 'list') {
    return (
      <motion.div
        {...motionProps}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 border-b border-line last:border-b-0 hover:bg-surface-subtle/50 transition-colors"
      >
        <button
          type="button"
          onClick={() => onPreview(doc)}
          className="flex items-center gap-3.5 min-w-0 text-left flex-1 cursor-pointer"
        >
          <div className="h-10 w-10 rounded-xl bg-surface-subtle text-accent flex items-center justify-center shrink-0 overflow-hidden">
            {doc.file.thumbnailUrl ? (
              <img
                src={doc.file.thumbnailUrl}
                alt={doc.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <DocumentMimeIcon mimeType={doc.file.mimeType} className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-fg truncate">{doc.title}</p>
            <p className="text-xs text-fg-muted mt-0.5 truncate tabular-nums">
              {typeLabel} · {formatFileSize(doc.file.size)} · {formatShortDate(doc.createdAt)}
              {doc.linkedEntity
                ? ` · ${DOCUMENT_LINKED_ENTITY_LABELS[doc.linkedEntity.type]}`
                : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          {expiryInfo ? (
            <span className={cn('text-xs font-medium tabular-nums', expiryInfo.toneClass)}>
              {expiryInfo.text}
            </span>
          ) : null}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPreview(doc)}
              aria-label={`Preview ${doc.title}`}
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDownload(doc)}
              aria-label={`Download ${doc.title}`}
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(doc)}
              aria-label={`Edit ${doc.title}`}
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(doc)}
              aria-label={`Delete ${doc.title}`}
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft/40 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.article
      {...motionProps}
      className="group rounded-2xl border border-line bg-surface p-5 flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onPreview(doc)}
            className="h-11 w-11 rounded-xl bg-surface-subtle text-accent flex items-center justify-center shrink-0 cursor-pointer overflow-hidden"
            aria-label={`Open ${doc.title}`}
          >
            {doc.file.thumbnailUrl ? (
              <img
                src={doc.file.thumbnailUrl}
                alt={doc.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <DocumentMimeIcon mimeType={doc.file.mimeType} className="h-5 w-5" />
            )}
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onDownload(doc)}
              aria-label={`Download ${doc.title}`}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(doc)}
              aria-label={`Edit ${doc.title}`}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(doc)}
              aria-label={`Delete ${doc.title}`}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft/40 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onPreview(doc)}
          className="block w-full text-left cursor-pointer"
        >
          <h3 className="text-sm font-semibold text-fg line-clamp-2 group-hover:text-accent transition-colors">
            {doc.title}
          </h3>
          <p className="text-xs text-fg-muted mt-1 truncate tabular-nums">
            {typeLabel} · {formatFileSize(doc.file.size)} · {formatShortDate(doc.createdAt)}
          </p>
        </button>

        {doc.tags.length > 0 ? (
          <p className="text-xs text-fg-muted truncate">
            {doc.tags
              .slice(0, 4)
              .map((t) => `#${t}`)
              .join('  ·  ')}
          </p>
        ) : null}
      </div>

      <div className="pt-3 border-t border-line flex items-center justify-between gap-2 text-xs">
        {expiryInfo ? (
          <span className={cn('font-medium tabular-nums', expiryInfo.toneClass)}>
            {expiryInfo.text}
          </span>
        ) : (
          <span className="text-fg-muted truncate">
            {doc.linkedEntity
              ? `Linked · ${DOCUMENT_LINKED_ENTITY_LABELS[doc.linkedEntity.type]}`
              : doc.file.name}
          </span>
        )}

        <button
          type="button"
          onClick={() => onPreview(doc)}
          className="font-medium text-accent hover:underline shrink-0 cursor-pointer"
        >
          {doc.file.inlinePreviewable ? 'Preview' : 'Details'}
        </button>
      </div>
    </motion.article>
  );
}

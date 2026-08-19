import {
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  type LucideIcon,
} from 'lucide-react';
import { DOCUMENT_MIME_LABELS, type DocumentAllowedMimeType } from '@/constants/documents';
import type { DocumentDTO } from '../schema';

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDocumentMimeIcon(mimeType: DocumentAllowedMimeType): LucideIcon {
  if (mimeType === 'image/jpeg' || mimeType === 'image/png') return ImageIcon;
  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return FileSpreadsheet;
  }
  return FileText;
}

export function getDocumentMimeShortLabel(mimeType: DocumentAllowedMimeType): string {
  return DOCUMENT_MIME_LABELS[mimeType] ?? 'Document';
}

export function getExpiryLabel(doc: Pick<DocumentDTO, 'expiryDate' | 'expiryStatus' | 'daysUntilExpiry'>): {
  text: string;
  toneClass: string;
} | null {
  if (!doc.expiryDate || doc.expiryStatus === 'none') return null;

  const days = doc.daysUntilExpiry ?? 0;
  if (doc.expiryStatus === 'expired') {
    const overdue = Math.abs(days);
    return {
      text: `Expired ${overdue}d ago`,
      toneClass: 'text-loss',
    };
  }
  if (doc.expiryStatus === 'expiring_soon') {
    return {
      text: days === 0 ? 'Expires today' : `Expires in ${days}d`,
      toneClass: 'text-amber-500 dark:text-amber-400',
    };
  }
  return {
    text: `Expires ${formatShortDate(doc.expiryDate)}`,
    toneClass: 'text-fg-muted',
  };
}

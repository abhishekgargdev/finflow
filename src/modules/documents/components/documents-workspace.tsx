'use client';

import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { DOCUMENT_TYPE_META, DOCUMENT_TYPES, type DocumentType } from '@/constants/documents';
import { cn } from '@/lib/utils';
import {
  useDeleteDocumentMutation,
  useDocumentsQuery,
  useSignedDocumentUrlMutation,
} from '../hooks';
import type { DocumentDTO } from '../schema';
import { DocumentItem } from './document-card';
import { DocumentPreviewDrawer } from './document-preview-drawer';
import { DocumentUploadModal } from './document-upload-modal';
import { formatFileSize } from './document-utils';

const TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  ...DOCUMENT_TYPES.map((value) => ({
    value,
    label: DOCUMENT_TYPE_META[value].label,
  })),
];

const EXPIRY_FILTER_OPTIONS = [
  { value: 'all', label: 'Any expiry' },
  { value: 'expiring_soon', label: 'Expiring within 30d' },
  { value: 'expired', label: 'Expired' },
  { value: 'has_expiry', label: 'Has expiry date' },
];

export function DocumentsWorkspaceSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 pb-6 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 w-40 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-14 rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export function DocumentsWorkspace() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | DocumentType>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [expiryFilter, setExpiryFilter] = useState<
    'all' | 'expiring_soon' | 'expired' | 'has_expiry'
  >('all');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentDTO | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentDTO | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentDTO | null>(null);

  const query = useDocumentsQuery({
    page,
    limit: 24,
    search: search.trim() || undefined,
    type: typeFilter,
    tag: tagFilter || undefined,
    expiryFilter,
  });

  const deleteMutation = useDeleteDocumentMutation();
  const signedUrlMutation = useSignedDocumentUrlMutation();

  const handleQuickDownload = async (doc: DocumentDTO) => {
    const signed = await signedUrlMutation.mutateAsync({
      id: doc.id,
      disposition: 'attachment',
    });
    const link = window.document.createElement('a');
    link.href = signed.url;
    link.download = signed.fileName;
    link.rel = 'noopener noreferrer';
    window.document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) return;
    await deleteMutation.mutateAsync({ id: deletingDoc.id, title: deletingDoc.title });
    if (previewDoc?.id === deletingDoc.id) {
      setPreviewDoc(null);
    }
    setDeletingDoc(null);
  };

  const data = query.data;
  const tagOptions = [
    { value: '', label: 'All tags' },
    ...(data?.availableTags ?? []).map((tag) => ({ value: tag, label: `#${tag}` })),
  ];

  const hasActiveFilters =
    search.trim().length > 0 ||
    typeFilter !== 'all' ||
    tagFilter.length > 0 ||
    expiryFilter !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Vault"
        description="Store bank statements, tax filings, insurance policies, and legal agreements with inline preview and renewal alerts."
        actions={
          <Button
            onClick={() => {
              setEditingDoc(null);
              setUploadOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Upload Document
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-fg-muted">Stored Documents</p>
          <p className="mt-1.5 text-2xl font-semibold text-fg tabular-nums">
            {data ? data.summary.totalDocuments : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-fg-muted">Total Vault Size</p>
          <p className="mt-1.5 text-2xl font-semibold text-fg tabular-nums">
            {data ? formatFileSize(data.summary.totalSizeBytes) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-fg-muted">Expiring in 30 Days</p>
          <p className="mt-1.5 text-2xl font-semibold text-amber-500 tabular-nums dark:text-amber-400">
            {data ? data.summary.expiringSoonCount : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-fg-muted">Expired</p>
          <p className="mt-1.5 text-2xl font-semibold text-loss tabular-nums">
            {data ? data.summary.expiredCount : '—'}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title, notes, tag, or file name…"
            leftSlot={<Search className="h-4 w-4 text-fg-muted" aria-hidden="true" />}
          />
        </div>

        <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-3 lg:flex">
          <div className="lg:w-44">
            <Select
              aria-label="Filter by document type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'all' | DocumentType);
                setPage(1);
              }}
              options={TYPE_FILTER_OPTIONS}
            />
          </div>

          <div className="lg:w-40">
            <Select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                setPage(1);
              }}
              options={tagOptions}
            />
          </div>

          <div className="lg:w-44">
            <Select
              aria-label="Filter by expiry"
              value={expiryFilter}
              onChange={(e) => {
                setExpiryFilter(
                  e.target.value as 'all' | 'expiring_soon' | 'expired' | 'has_expiry',
                );
                setPage(1);
              }}
              options={EXPIRY_FILTER_OPTIONS}
            />
          </div>

          <div
            role="group"
            aria-label="Document layout"
            className="inline-flex shrink-0 self-start rounded-xl border border-line bg-surface-subtle p-1 sm:self-auto"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              className={cn(
                'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors',
                viewMode === 'grid'
                  ? 'bg-surface text-fg shadow-sm'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={cn(
                'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors',
                viewMode === 'list'
                  ? 'bg-surface text-fg shadow-sm'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Could not load your documents"
          message={query.error instanceof Error ? query.error.message : 'Unexpected server error'}
          onRetry={() => void query.refetch()}
        />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          illustration={hasActiveFilters ? 'searchNotFound' : 'documents'}
          illustrationTone="accent"
          title={hasActiveFilters ? 'No matching documents' : 'Your Document Vault is empty'}
          description={
            hasActiveFilters
              ? 'Try clearing your search or adjusting the type, tag, or expiry filters.'
              : 'Upload bank statements, insurance policies, tax returns, or receipts to preview them anytime and get expiry alerts.'
          }
          actionLabel={hasActiveFilters ? 'Clear Filters' : 'Upload First Document'}
          onAction={() => {
            if (hasActiveFilters) {
              setSearch('');
              setTypeFilter('all');
              setTagFilter('');
              setExpiryFilter('all');
              setPage(1);
            } else {
              setEditingDoc(null);
              setUploadOpen(true);
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.items.map((doc, idx) => (
                <DocumentItem
                  key={doc.id}
                  document={doc}
                  viewMode="grid"
                  index={idx}
                  onPreview={setPreviewDoc}
                  onDownload={handleQuickDownload}
                  onEdit={(d) => {
                    setEditingDoc(d);
                    setUploadOpen(true);
                  }}
                  onDelete={setDeletingDoc}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              {data.items.map((doc, idx) => (
                <DocumentItem
                  key={doc.id}
                  document={doc}
                  viewMode="list"
                  index={idx}
                  onPreview={setPreviewDoc}
                  onDownload={handleQuickDownload}
                  onEdit={(d) => {
                    setEditingDoc(d);
                    setUploadOpen(true);
                  }}
                  onDelete={setDeletingDoc}
                />
              ))}
            </div>
          )}

          {data.pagination.totalPages > 1 ? (
            <Pagination
              page={data.pagination.page}
              totalPages={data.pagination.totalPages}
              totalItems={data.pagination.total}
              pageSize={data.pagination.limit}
              onPageChange={setPage}
            />
          ) : null}
        </div>
      )}

      <DocumentUploadModal
        open={uploadOpen}
        editingDocument={editingDoc}
        onClose={() => {
          setUploadOpen(false);
          setEditingDoc(null);
        }}
      />

      <DocumentPreviewDrawer
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onEdit={(doc) => {
          setPreviewDoc(null);
          setEditingDoc(doc);
          setUploadOpen(true);
        }}
        onDelete={(doc) => setDeletingDoc(doc)}
      />

      <ConfirmDialog
        open={Boolean(deletingDoc)}
        onClose={() => setDeletingDoc(null)}
        onConfirm={handleConfirmDelete}
        title="Delete document?"
        description={
          deletingDoc
            ? `"${deletingDoc.title}" will be moved to trash. You can undo this action immediately from the confirmation toast.`
            : ''
        }
        confirmLabel="Delete Document"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

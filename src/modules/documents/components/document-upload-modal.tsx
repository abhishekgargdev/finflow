'use client';

import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { MediaUploader } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import {
  DOCUMENT_LIMITS,
  DOCUMENT_LINKED_ENTITY_LABELS,
  DOCUMENT_LINKED_ENTITY_TYPES,
  DOCUMENT_TYPE_META,
  DOCUMENT_TYPES,
  type DocumentLinkedEntityType,
  type DocumentType,
} from '@/constants/documents';
import type { MediaAssetDTO } from '@/modules/media/schema';
import { useCreateDocumentMutation, useUpdateDocumentMutation } from '../hooks';
import type { DocumentDTO } from '../schema';
import { formatFileSize } from './document-utils';

export interface DocumentUploadModalProps {
  open: boolean;
  onClose: () => void;
  editingDocument?: DocumentDTO | null;
}

const TYPE_OPTIONS = DOCUMENT_TYPES.map((value) => ({
  value,
  label: DOCUMENT_TYPE_META[value].label,
}));

const LINKED_TYPE_OPTIONS = [
  { value: '', label: 'None (standalone document)' },
  ...DOCUMENT_LINKED_ENTITY_TYPES.map((value) => ({
    value,
    label: DOCUMENT_LINKED_ENTITY_LABELS[value],
  })),
];

export function DocumentUploadModal({
  open,
  onClose,
  editingDocument = null,
}: DocumentUploadModalProps) {
  const modalKey = `${open ? 'open' : 'closed'}-${editingDocument?.id ?? 'new'}`;
  return (
    <DocumentUploadModalInner
      key={modalKey}
      open={open}
      onClose={onClose}
      editingDocument={editingDocument}
    />
  );
}

function DocumentUploadModalInner({
  open,
  onClose,
  editingDocument = null,
}: DocumentUploadModalProps) {
  const isEditing = Boolean(editingDocument);

  const [title, setTitle] = useState(() => editingDocument?.title ?? '');
  const [type, setType] = useState<DocumentType>(
    () => editingDocument?.type ?? 'bank_statement',
  );
  const [tagsInput, setTagsInput] = useState(
    () => editingDocument?.tags.join(', ') ?? '',
  );
  const [expiryDate, setExpiryDate] = useState(() =>
    editingDocument?.expiryDate ? editingDocument.expiryDate.slice(0, 10) : '',
  );
  const [linkedType, setLinkedType] = useState<'' | DocumentLinkedEntityType>(
    () => editingDocument?.linkedEntity?.type ?? '',
  );
  const [linkedId, setLinkedId] = useState(
    () => editingDocument?.linkedEntity?.id ?? '',
  );
  const [notes, setNotes] = useState(() => editingDocument?.notes ?? '');
  const [uploadedAsset, setUploadedAsset] = useState<MediaAssetDTO | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const createMutation = useCreateDocumentMutation();
  const updateMutation = useUpdateDocumentMutation();
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const handleMediaUploaded = (asset: MediaAssetDTO) => {
    setFileError(null);
    setUploadedAsset(asset);
    if (!title.trim()) {
      const stem = asset.originalName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(stem.slice(0, DOCUMENT_LIMITS.MAX_TITLE_LENGTH));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setFileError('Please enter a document title.');
      return;
    }
    if (!isEditing && !uploadedAsset) {
      setFileError('Please upload a PDF, JPG, PNG, WebP, XLSX, or DOCX file first.');
      return;
    }

    const parsedTags = tagsInput
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    const payload: Record<string, unknown> = {
      title: title.trim(),
      type,
      tags: parsedTags,
      expiryDate: expiryDate || null,
      notes: notes.trim(),
      linkedEntity:
        linkedType && linkedId.trim()
          ? { type: linkedType, id: linkedId.trim() }
          : null,
      ...(uploadedAsset ? { mediaId: uploadedAsset.id } : {}),
    };

    if (editingDocument) {
      await updateMutation.mutateAsync({
        id: editingDocument.id,
        jsonPayload: payload,
      });
    } else {
      await createMutation.mutateAsync({
        jsonPayload: payload,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => undefined : onClose}
      title={isEditing ? 'Edit Document' : 'Upload Financial Document'}
      description={
        isEditing
          ? 'Update metadata, renewal date, or replace the attached file.'
          : 'Accepted formats: PDF, JPG, PNG, XLSX, DOCX up to 10 MB.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="document-upload-form" loading={isSubmitting}>
            {isEditing ? 'Save Changes' : 'Upload Document'}
          </Button>
        </>
      }
    >
      <form id="document-upload-form" onSubmit={handleSubmit} className="space-y-4">
        <MediaUploader
          kind="document"
          allowCamera
          linkedEntity={
            editingDocument
              ? { entityType: 'document', entityId: editingDocument.id }
              : undefined
          }
          helperText={
            isEditing && editingDocument
              ? `Current file: ${editingDocument.file.name} (${formatFileSize(editingDocument.file.size)})`
              : 'PDF, JPG, PNG, WebP, XLSX, DOCX · Max 10 MB · Private encrypted delivery'
          }
          onUploaded={handleMediaUploaded}
          onError={setFileError}
          disabled={isSubmitting}
        />

        {fileError ? <p className="text-xs text-loss">{fileError}</p> : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FieldWrapper label="Title" htmlFor="doc-title" required>
            <Input
              id="doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. HDFC Health Policy 2026"
              disabled={isSubmitting}
              required
            />
          </FieldWrapper>

          <FieldWrapper label="Document Type" htmlFor="doc-type" required>
            <Select
              id="doc-type"
              value={type}
              onChange={(e) => setType(e.target.value as DocumentType)}
              options={TYPE_OPTIONS}
              disabled={isSubmitting}
            />
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FieldWrapper
            label="Expiry / Renewal Date"
            htmlFor="doc-expiry"
            hint="Optional. Triggers email reminders before expiry."
          >
            <Input
              id="doc-expiry"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              disabled={isSubmitting}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Tags"
            htmlFor="doc-tags"
            hint="Comma-separated (e.g. fy26, insurance, hdfc)"
          >
            <Input
              id="doc-tags"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="tax, 80c, policy"
              disabled={isSubmitting}
            />
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FieldWrapper label="Link to Record (optional)" htmlFor="doc-linked-type">
            <Select
              id="doc-linked-type"
              value={linkedType}
              onChange={(e) => setLinkedType(e.target.value as '' | DocumentLinkedEntityType)}
              options={LINKED_TYPE_OPTIONS}
              disabled={isSubmitting}
            />
          </FieldWrapper>

          {linkedType ? (
            <FieldWrapper
              label={`${DOCUMENT_LINKED_ENTITY_LABELS[linkedType]} ID`}
              htmlFor="doc-linked-id"
            >
              <Input
                id="doc-linked-id"
                value={linkedId}
                onChange={(e) => setLinkedId(e.target.value)}
                placeholder="Paste record ID"
                disabled={isSubmitting}
              />
            </FieldWrapper>
          ) : null}
        </div>

        <FieldWrapper label="Notes" htmlFor="doc-notes">
          <textarea
            id="doc-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSubmitting}
            placeholder="Policy number, renewal instructions, or filing reference…"
            className="w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm text-fg border border-line placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 resize-y"
          />
        </FieldWrapper>
      </form>
    </Modal>
  );
}

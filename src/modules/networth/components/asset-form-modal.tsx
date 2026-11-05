'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { CurrencyCode } from '@/constants/currencies';
import {
  PHYSICAL_ASSET_TYPES,
  PHYSICAL_ASSET_TYPE_META,
  type PhysicalAssetType,
} from '@/constants/networth';
import {
  isSafeAssetDocumentUrl,
  type AssetDTO,
  type AssetDocumentAttachmentInput,
  type CreateAssetInput,
  type UpdateAssetInput,
} from '@/modules/networth/schema';

interface AssetFormModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  editingAsset: AssetDTO | null;
  submitting: boolean;
  onCreate: (input: CreateAssetInput) => Promise<void>;
  onUpdate: (id: string, input: UpdateAssetInput) => Promise<void>;
}

type RateMode = 'none' | 'appreciation' | 'depreciation';

const ASSET_TYPE_OPTIONS = PHYSICAL_ASSET_TYPES.map((type) => ({
  value: type,
  label: PHYSICAL_ASSET_TYPE_META[type].label,
}));

function toDateInputValue(iso?: string): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

function resolveInitialRate(asset: AssetDTO | null): { mode: RateMode; percent: string } {
  if (!asset) return { mode: 'appreciation', percent: '6' };
  if (asset.appreciationRate && asset.appreciationRate > 0) {
    return { mode: 'appreciation', percent: String(asset.appreciationRate) };
  }
  if (asset.depreciationRate && asset.depreciationRate > 0) {
    return { mode: 'depreciation', percent: String(asset.depreciationRate) };
  }
  return { mode: 'none', percent: '' };
}

function AssetFormBody({
  currency,
  editingAsset,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: Omit<AssetFormModalProps, 'open'>) {
  const initialRate = resolveInitialRate(editingAsset);
  const [name, setName] = useState(editingAsset?.name ?? '');
  const [type, setType] = useState<PhysicalAssetType>(editingAsset?.type ?? 'property');
  const [purchaseDate, setPurchaseDate] = useState(toDateInputValue(editingAsset?.purchaseDate));
  const [purchaseValue, setPurchaseValue] = useState<number | null>(
    editingAsset ? editingAsset.purchaseValue : null,
  );
  const [currentValue, setCurrentValue] = useState<number | null>(
    editingAsset ? editingAsset.currentValue : null,
  );
  const [rateMode, setRateMode] = useState<RateMode>(initialRate.mode);
  const [ratePercent, setRatePercent] = useState(initialRate.percent);
  const [notes, setNotes] = useState(editingAsset?.notes ?? '');
  const [valuationNote, setValuationNote] = useState('');
  const [aiReminder, setAiReminder] = useState(
    editingAsset ? editingAsset.aiValuationReminderEnabled : true,
  );
  const [documents, setDocuments] = useState<AssetDocumentAttachmentInput[]>(
    editingAsset?.documents ?? [],
  );
  const [newDocName, setNewDocName] = useState('');
  const [newDocUrl, setNewDocUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleTypeChange = (nextType: PhysicalAssetType) => {
    setType(nextType);
    if (!editingAsset) {
      const meta = PHYSICAL_ASSET_TYPE_META[nextType];
      if (meta.defaultTrend === 'appreciating' && meta.suggestedAnnualRatePercent) {
        setRateMode('appreciation');
        setRatePercent(String(meta.suggestedAnnualRatePercent));
      } else if (meta.defaultTrend === 'depreciating' && meta.suggestedAnnualRatePercent) {
        setRateMode('depreciation');
        setRatePercent(String(meta.suggestedAnnualRatePercent));
      } else {
        setRateMode('none');
        setRatePercent('');
      }
    }
  };

  const handleAddDocument = () => {
    const trimmedName = newDocName.trim();
    const trimmedUrl = newDocUrl.trim();
    if (!trimmedName || !trimmedUrl) {
      setFormError('Enter both a document label and a valid HTTPS or FinFlow document link.');
      return;
    }
    if (!isSafeAssetDocumentUrl(trimmedUrl)) {
      setFormError('Document URL must start with https:// or /documents/.');
      return;
    }
    setFormError(null);
    setDocuments((prev) => [...prev, { name: trimmedName, url: trimmedUrl }]);
    setNewDocName('');
    setNewDocUrl('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFormError('Asset name must be at least 2 characters.');
      return;
    }
    if (purchaseValue === null || purchaseValue < 0 || currentValue === null || currentValue < 0) {
      setFormError('Enter valid purchase and current values.');
      return;
    }

    const parsedRate = rateMode === 'none' ? null : Number(ratePercent);
    if (
      rateMode !== 'none' &&
      (Number.isNaN(parsedRate) || parsedRate === null || parsedRate < 0 || parsedRate > 100)
    ) {
      setFormError('Annual rate must be between 0% and 100%.');
      return;
    }

    setFormError(null);
    const payload: CreateAssetInput = {
      name: name.trim(),
      type,
      currency,
      purchaseDate: new Date(`${purchaseDate}T00:00:00.000Z`),
      purchaseValue,
      currentValue,
      appreciationRate: rateMode === 'appreciation' ? parsedRate : null,
      depreciationRate: rateMode === 'depreciation' ? parsedRate : null,
      notes: notes.trim(),
      documents,
      aiValuationReminderEnabled: aiReminder,
    };

    if (editingAsset) {
      await onUpdate(editingAsset.id, {
        ...payload,
        valuationNote: valuationNote.trim() || undefined,
      });
    } else {
      await onCreate(payload);
    }
    onClose();
  };

  return (
    <form id="asset-form" onSubmit={handleSubmit} className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="rounded-xl border border-loss/40 bg-loss-soft px-3.5 py-2.5 text-xs text-loss"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldWrapper label="Asset Name" htmlFor="asset-name" required>
          <Input
            id="asset-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. 2BHK Indiranagar Apartment"
            disabled={submitting}
            required
          />
        </FieldWrapper>

        <FieldWrapper label="Asset Category" htmlFor="asset-type" required>
          <Select
            id="asset-type"
            value={type}
            onChange={(e) => handleTypeChange(e.target.value as PhysicalAssetType)}
            options={ASSET_TYPE_OPTIONS}
            disabled={submitting}
          />
        </FieldWrapper>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FieldWrapper label="Purchase Date" htmlFor="asset-purchase-date" required>
          <Input
            id="asset-purchase-date"
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
            disabled={submitting}
            required
          />
        </FieldWrapper>

        <FieldWrapper label="Purchase Value" htmlFor="asset-purchase-value" required>
          <MoneyInput
            id="asset-purchase-value"
            value={purchaseValue}
            onChange={(val) => {
              setPurchaseValue(val);
              if (!editingAsset && currentValue === null && val !== null) {
                setCurrentValue(val);
              }
            }}
            currency={currency}
            disabled={submitting}
          />
        </FieldWrapper>

        <FieldWrapper label="Current Estimated Value" htmlFor="asset-current-value" required>
          <MoneyInput
            id="asset-current-value"
            value={currentValue}
            onChange={setCurrentValue}
            currency={currency}
            disabled={submitting}
          />
        </FieldWrapper>
      </div>

      {editingAsset && currentValue !== editingAsset.currentValue ? (
        <FieldWrapper
          label="Valuation Change Note"
          htmlFor="asset-val-note"
          hint="Stored in this asset's valuation history log."
        >
          <Input
            id="asset-val-note"
            value={valuationNote}
            onChange={(e) => setValuationNote(e.target.value)}
            placeholder="e.g. Updated from recent builder rate or IDV renewal"
            disabled={submitting}
          />
        </FieldWrapper>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldWrapper label="Annual Value Trend" htmlFor="asset-rate-mode">
          <Select
            id="asset-rate-mode"
            value={rateMode}
            onChange={(e) => setRateMode(e.target.value as RateMode)}
            options={[
              { value: 'appreciation', label: 'Appreciation Rate (% / yr)' },
              { value: 'depreciation', label: 'Depreciation Rate (% / yr)' },
              { value: 'none', label: 'No Automatic Projection' },
            ]}
            disabled={submitting}
          />
        </FieldWrapper>

        <FieldWrapper
          label={rateMode === 'depreciation' ? 'Depreciation (% / yr)' : 'Appreciation (% / yr)'}
          htmlFor="asset-rate-value"
        >
          <Input
            id="asset-rate-value"
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={ratePercent}
            onChange={(e) => setRatePercent(e.target.value)}
            placeholder="0"
            disabled={submitting || rateMode === 'none'}
          />
        </FieldWrapper>
      </div>

      <FieldWrapper label="Notes & Identifiers" htmlFor="asset-notes">
        <Textarea
          id="asset-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Registration details, hallmark purity, serial number, or location notes"
          disabled={submitting}
        />
      </FieldWrapper>

      <div className="space-y-2.5 pt-2 border-t border-line">
        <p className="text-xs font-medium text-fg">
          Linked Documents (Deeds, Invoices, Appraisals)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <Input
            value={newDocName}
            onChange={(e) => setNewDocName(e.target.value)}
            placeholder="Document title"
            disabled={submitting}
          />
          <Input
            value={newDocUrl}
            onChange={(e) => setNewDocUrl(e.target.value)}
            placeholder="https://... or /documents/..."
            disabled={submitting}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleAddDocument}
            disabled={submitting}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Attach
          </Button>
        </div>

        {documents.length > 0 ? (
          <ul className="space-y-1.5">
            {documents.map((doc, idx) => (
              <li
                key={`${doc.url}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2 text-xs"
              >
                <span className="truncate text-fg">
                  {doc.name} <span className="text-fg-muted">({doc.url})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDocuments((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${doc.name}`}
                  className="text-fg-muted hover:text-loss transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <Switch
        id="asset-ai-reminder"
        checked={aiReminder}
        onCheckedChange={setAiReminder}
        disabled={submitting}
        label="6-month AI valuation reminder"
        description="Notify me every 6 months when this asset is due for a fresh valuation check."
      />
    </form>
  );
}

export function AssetFormModal({
  open,
  onClose,
  currency,
  editingAsset,
  submitting,
  onCreate,
  onUpdate,
}: AssetFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      size="lg"
      title={editingAsset ? 'Edit Non-Market Asset' : 'Add Non-Market Asset'}
      description="Track property, vehicles, physical gold, jewellery, gadgets, business equity, or cash reserves."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="asset-form" loading={submitting}>
            {editingAsset ? 'Save Changes' : 'Add Asset'}
          </Button>
        </>
      }
    >
      {open ? (
        <AssetFormBody
          key={editingAsset ? `${editingAsset.id}:${editingAsset.updatedAt}` : 'new-asset'}
          currency={currency}
          editingAsset={editingAsset}
          submitting={submitting}
          onClose={onClose}
          onCreate={onCreate}
          onUpdate={onUpdate}
        />
      ) : null}
    </Modal>
  );
}

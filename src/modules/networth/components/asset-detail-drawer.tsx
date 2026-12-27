'use client';

import { Calendar, ExternalLink, FileText, History, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { PHYSICAL_ASSET_TYPE_META } from '@/constants/networth';
import { formatMoney } from '@/lib/money';
import { RecordHistoryDrawer } from '@/modules/activity/components';
import {
  useAssetAiValuationReviewMutation,
  useRecordAssetValuationMutation,
} from '@/modules/networth/hooks';
import type { AssetAiValuationReviewDTO, AssetDTO } from '@/modules/networth/schema';

interface AssetDetailDrawerProps {
  asset: AssetDTO | null;
  onClose: () => void;
  onEdit: (asset: AssetDTO) => void;
  onDelete: (asset: AssetDTO) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function AssetDetailBody({ asset }: { asset: AssetDTO }) {
  const [newValMinor, setNewValMinor] = useState<number | null>(asset.currentValue);
  const [valNotes, setValNotes] = useState('');
  const [aiReview, setAiReview] = useState<AssetAiValuationReviewDTO | null>(null);

  const recordValuation = useRecordAssetValuationMutation();
  const requestAiReview = useAssetAiValuationReviewMutation();

  const handleRecordValuation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newValMinor === null || newValMinor < 0) return;
    await recordValuation.mutateAsync({
      id: asset.id,
      input: {
        valueMinor: newValMinor,
        source: 'manual',
        notes: valNotes.trim(),
      },
    });
    setValNotes('');
  };

  const handleRunAiReview = async () => {
    const review = await requestAiReview.mutateAsync(asset.id);
    setAiReview(review);
  };

  return (
    <div className="space-y-6">
      {/* Core Valuation Summary */}
      <div className="grid grid-cols-1 gap-4 border-b border-line pb-5 min-[380px]:grid-cols-2">
        <div>
          <p className="text-xs text-fg-muted">Current Value</p>
          <AmountText
            minorUnits={asset.currentValue}
            currency={asset.currency}
            kind="neutral"
            className="mt-0.5 block text-xl font-semibold text-fg"
          />
          <p className="mt-0.5 text-[11px] text-fg-muted">
            Valued {asset.daysSinceLastValuation}d ago
          </p>
        </div>
        <div>
          <p className="text-xs text-fg-muted">Gain / Loss vs Purchase</p>
          <AmountText
            minorUnits={asset.gainLossMinor}
            currency={asset.currency}
            showSign
            className="mt-0.5 block text-xl font-semibold"
          />
          <p className="mt-0.5 text-[11px] text-fg-muted tabular-nums">
            {asset.gainLossPercent > 0 ? '+' : ''}
            {asset.gainLossPercent}% · Cost{' '}
            {formatMoney(asset.purchaseValue, { currency: asset.currency })}
          </p>
        </div>
        <div>
          <p className="text-xs text-fg-muted">Rate-Projected Book Value</p>
          <p className="mt-0.5 text-sm font-medium text-fg tabular-nums">
            {formatMoney(asset.projectedValueMinor, { currency: asset.currency })}
          </p>
        </div>
        <div>
          <p className="text-xs text-fg-muted">Configured Annual Rate</p>
          <p className="mt-0.5 text-sm font-medium text-fg tabular-nums">
            {asset.appreciationRate
              ? `+${asset.appreciationRate}% appreciation`
              : asset.depreciationRate
                ? `-${asset.depreciationRate}% depreciation`
                : 'Manual only'}
          </p>
        </div>
      </div>

      {/* Quick Manual Valuation Log */}
      <form onSubmit={handleRecordValuation} className="space-y-3 border-b border-line pb-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
            Log Manual Valuation
          </h3>
          {asset.needsValuationReview ? (
            <span className="text-[11px] font-medium text-warning">6-month check due</span>
          ) : null}
        </div>
        <MoneyInput
          value={newValMinor}
          onChange={setNewValMinor}
          currency={asset.currency}
          disabled={recordValuation.isPending}
        />
        <div className="flex items-center gap-2">
          <Input
            value={valNotes}
            onChange={(e) => setValNotes(e.target.value)}
            placeholder="Note (e.g. Q4 dealer quote or IDV)"
            disabled={recordValuation.isPending}
          />
          <Button
            type="submit"
            size="sm"
            loading={recordValuation.isPending}
            disabled={newValMinor === null}
          >
            Update
          </Button>
        </div>
      </form>

      {/* On-Demand AI Valuation Checklist */}
      <div className="space-y-3 border-b border-line pb-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
            AI Valuation Check
          </h3>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRunAiReview}
            loading={requestAiReview.isPending}
            leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
          >
            Run Checklist
          </Button>
        </div>

        {aiReview ? (
          <div className="space-y-2.5 rounded-xl border border-line bg-surface-subtle p-3.5 text-xs">
            <p className="leading-relaxed text-fg">{aiReview.summary}</p>
            <ul className="list-disc space-y-1.5 pl-4 text-fg-muted">
              {aiReview.checklist.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>
            <p className="border-t border-line pt-1 text-[11px] text-fg-muted">
              {aiReview.disclaimer}
            </p>
          </div>
        ) : (
          <p className="text-xs text-fg-muted">
            Generate a PII-stripped valuation review checklist using only your recorded figures.
          </p>
        )}
      </div>

      {/* Valuation History */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-fg-muted uppercase">
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Valuation History ({asset.valuationHistory.length})</span>
        </div>
        <ul className="space-y-2">
          {asset.valuationHistory.map((entry, idx) => (
            <li
              key={`${entry.valuedAt}-${idx}`}
              className="flex items-start justify-between gap-3 border-b border-line py-2 text-xs last:border-b-0"
            >
              <div className="min-w-0">
                <p className="font-medium text-fg capitalize">{entry.source} valuation</p>
                {entry.notes ? (
                  <p className="mt-0.5 truncate text-fg-muted">{entry.notes}</p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold text-fg tabular-nums">
                  {formatMoney(entry.valueMinor, { currency: asset.currency })}
                </p>
                <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-fg-muted">
                  <Calendar className="h-3 w-3" aria-hidden="true" />
                  {formatDate(entry.valuedAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Documents & Notes */}
      {asset.documents.length > 0 ? (
        <div className="space-y-2 border-t border-line pt-2">
          <h3 className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
            Attached Documents
          </h3>
          <ul className="space-y-1.5">
            {asset.documents.map((doc, idx) => (
              <li key={`${doc.url}-${idx}`}>
                <a
                  href={doc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2 text-xs text-fg transition-colors hover:text-accent"
                >
                  <span className="flex items-center gap-2 truncate">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                    <span className="truncate">{doc.name}</span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {asset.notes ? (
        <div className="space-y-1 border-t border-line pt-2">
          <h3 className="text-xs font-semibold tracking-wider text-fg-muted uppercase">Notes</h3>
          <p className="text-xs leading-relaxed whitespace-pre-wrap text-fg-muted">{asset.notes}</p>
        </div>
      ) : null}
    </div>
  );
}

export function AssetDetailDrawer({ asset, onClose, onEdit, onDelete }: AssetDetailDrawerProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const meta = asset ? PHYSICAL_ASSET_TYPE_META[asset.type] : null;

  return (
    <>
      <Drawer
        open={Boolean(asset)}
        onClose={onClose}
        title={asset?.name ?? 'Asset Details'}
        description={
          meta ? `${meta.label} · Purchased ${formatDate(asset!.purchaseDate)}` : undefined
        }
        footer={
          asset ? (
            <div className="flex w-full items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDelete(asset)}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-loss" />}
                className="text-loss hover:bg-loss-soft"
              >
                Delete
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setHistoryOpen(true)}
                  leftIcon={<History className="h-3.5 w-3.5" />}
                >
                  History
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onEdit(asset)}
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                >
                  Edit Asset
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {asset ? <AssetDetailBody key={`${asset.id}:${asset.updatedAt}`} asset={asset} /> : null}
      </Drawer>

      <RecordHistoryDrawer
        open={historyOpen && Boolean(asset)}
        onClose={() => setHistoryOpen(false)}
        entity="asset"
        entityId={asset?.id ?? null}
        title={asset?.name}
      />
    </>
  );
}

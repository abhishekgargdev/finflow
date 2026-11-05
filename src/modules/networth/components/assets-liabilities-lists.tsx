'use client';

import {
  AlertCircle,
  ChevronRight,
  Landmark,
  Link2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  LIABILITY_TYPES,
  LIABILITY_TYPE_META,
  PHYSICAL_ASSET_TYPES,
  PHYSICAL_ASSET_TYPE_META,
  type LiabilityType,
  type PhysicalAssetType,
} from '@/constants/networth';
import { formatMoney } from '@/lib/money';
import type { AssetDTO, LiabilityDTO } from '@/modules/networth/schema';

interface AssetsLiabilitiesListsProps {
  assets: AssetDTO[];
  assetsLoading: boolean;
  assetsError: string | null;
  onRetryAssets: () => void;
  assetSearch: string;
  onAssetSearchChange: (value: string) => void;
  assetTypeFilter: PhysicalAssetType | '';
  onAssetTypeFilterChange: (value: PhysicalAssetType | '') => void;
  onAddAsset: () => void;
  onInspectAsset: (asset: AssetDTO) => void;
  onEditAsset: (asset: AssetDTO) => void;
  onDeleteAsset: (asset: AssetDTO) => void;

  liabilities: LiabilityDTO[];
  liabilitiesLoading: boolean;
  liabilitiesError: string | null;
  onRetryLiabilities: () => void;
  liabilitySearch: string;
  onLiabilitySearchChange: (value: string) => void;
  liabilityTypeFilter: LiabilityType | '';
  onLiabilityTypeFilterChange: (value: LiabilityType | '') => void;
  onAddLiability: () => void;
  onEditLiability: (liability: LiabilityDTO) => void;
  onDeleteLiability: (liability: LiabilityDTO) => void;
}

const ASSET_FILTER_OPTIONS = [
  { value: '', label: 'All asset types' },
  ...PHYSICAL_ASSET_TYPES.map((t) => ({ value: t, label: PHYSICAL_ASSET_TYPE_META[t].shortLabel })),
];

const LIABILITY_FILTER_OPTIONS = [
  { value: '', label: 'All liability types' },
  ...LIABILITY_TYPES.map((t) => ({ value: t, label: LIABILITY_TYPE_META[t].shortLabel })),
];

export function AssetsLiabilitiesLists(props: AssetsLiabilitiesListsProps) {
  const [activeTab, setActiveTab] = useState<'assets' | 'liabilities'>('assets');

  return (
    <Card variant="glass" padding="md" className="space-y-5">
      {/* Header Tabs + Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-line pb-4">
        <div
          role="tablist"
          aria-label="Net worth ledger sections"
          className="inline-flex items-center rounded-xl border border-line bg-surface-subtle p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assets'}
            onClick={() => setActiveTab('assets')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer min-h-[36px] ${
              activeTab === 'assets'
                ? 'bg-accent text-white'
                : 'text-fg-muted hover:text-fg'
            }`}
          >
            Non-Market Assets ({props.assets.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'liabilities'}
            onClick={() => setActiveTab('liabilities')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer min-h-[36px] ${
              activeTab === 'liabilities'
                ? 'bg-accent text-white'
                : 'text-fg-muted hover:text-fg'
            }`}
          >
            Liabilities ({props.liabilities.length})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {activeTab === 'assets' ? (
            <>
              <div className="relative sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-muted"
                  aria-hidden="true"
                />
                <Input
                  value={props.assetSearch}
                  onChange={(e) => props.onAssetSearchChange(e.target.value)}
                  placeholder="Search assets..."
                  className="pl-9"
                  aria-label="Search assets"
                />
              </div>
              <div className="sm:w-44">
                <Select
                  value={props.assetTypeFilter}
                  onChange={(e) =>
                    props.onAssetTypeFilterChange(e.target.value as PhysicalAssetType | '')
                  }
                  options={ASSET_FILTER_OPTIONS}
                  aria-label="Filter by asset category"
                />
              </div>
              <Button
                size="sm"
                onClick={props.onAddAsset}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add Asset
              </Button>
            </>
          ) : (
            <>
              <div className="relative sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-muted"
                  aria-hidden="true"
                />
                <Input
                  value={props.liabilitySearch}
                  onChange={(e) => props.onLiabilitySearchChange(e.target.value)}
                  placeholder="Search liabilities..."
                  className="pl-9"
                  aria-label="Search liabilities"
                />
              </div>
              <div className="sm:w-44">
                <Select
                  value={props.liabilityTypeFilter}
                  onChange={(e) =>
                    props.onLiabilityTypeFilterChange(e.target.value as LiabilityType | '')
                  }
                  options={LIABILITY_FILTER_OPTIONS}
                  aria-label="Filter by liability category"
                />
              </div>
              <Button
                size="sm"
                onClick={props.onAddLiability}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add Liability
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Assets Panel */}
      {activeTab === 'assets' ? (
        props.assetsLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : props.assetsError ? (
          <ErrorState message={props.assetsError} onRetry={props.onRetryAssets} />
        ) : props.assets.length === 0 ? (
          <EmptyState
            illustration="assetVault"
            illustrationTone="accent"
            title="No non-market assets yet"
            description="Add real estate, vehicles, physical gold, jewellery, gadgets, or private business equity to complete your net worth."
            actionLabel="Add First Asset"
            onAction={props.onAddAsset}
          />
        ) : (
          <div className="divide-y divide-line">
            {props.assets.map((asset) => {
              const meta = PHYSICAL_ASSET_TYPE_META[asset.type];
              return (
                <div
                  key={asset.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0 group"
                >
                  <button
                    type="button"
                    onClick={() => props.onInspectAsset(asset)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span
                      className="mt-1.5 h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-medium text-fg group-hover:text-accent transition-colors truncate">
                          {asset.name}
                        </span>
                        <span className="text-xs text-fg-muted">{meta.shortLabel}</span>
                        {asset.needsValuationReview ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                            <AlertCircle className="h-3 w-3" aria-hidden="true" />
                            Review due ({asset.daysSinceLastValuation}d)
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-fg-muted mt-0.5 tabular-nums">
                        Purchase {formatMoney(asset.purchaseValue, { currency: asset.currency })} ·{' '}
                        {asset.appreciationRate
                          ? `+${asset.appreciationRate}%/yr`
                          : asset.depreciationRate
                            ? `-${asset.depreciationRate}%/yr`
                            : 'Manual valuation'}
                        {asset.documents.length > 0 ? ` · ${asset.documents.length} doc` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pl-5 sm:pl-0 shrink-0">
                    <div className="text-left sm:text-right">
                      <AmountText
                        minorUnits={asset.currentValue}
                        currency={asset.currency}
                        kind="neutral"
                        className="text-sm font-semibold text-fg block"
                      />
                      <span
                        className={`text-xs tabular-nums ${
                          asset.gainLossMinor > 0
                            ? 'text-gain'
                            : asset.gainLossMinor < 0
                              ? 'text-loss'
                              : 'text-fg-muted'
                        }`}
                      >
                        {formatMoney(asset.gainLossMinor, {
                          currency: asset.currency,
                          showSign: true,
                          compact: true,
                        })}{' '}
                        ({asset.gainLossPercent > 0 ? '+' : ''}
                        {asset.gainLossPercent}%)
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => props.onEditAsset(asset)}
                        aria-label={`Edit ${asset.name}`}
                        className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onDeleteAsset(asset)}
                        aria-label={`Delete ${asset.name}`}
                        className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onInspectAsset(asset)}
                        aria-label={`Inspect ${asset.name}`}
                        className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-accent hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : props.liabilitiesLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : props.liabilitiesError ? (
        <ErrorState message={props.liabilitiesError} onRetry={props.onRetryLiabilities} />
      ) : props.liabilities.length === 0 ? (
        <EmptyState
          illustration="securityShield"
          illustrationTone="loss"
          title="No liabilities recorded"
          description="Track home loans, auto loans, personal loans, or card debt here. Active borrowed loans from Lending are already included automatically."
          actionLabel="Add Liability"
          onAction={props.onAddLiability}
        />
      ) : (
        <div className="divide-y divide-line">
          {props.liabilities.map((liab) => {
            const meta = LIABILITY_TYPE_META[liab.type];
            return (
              <div
                key={liab.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span
                    className="mt-1.5 h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-medium text-fg truncate">{liab.name}</span>
                      <span className="text-xs text-fg-muted">{meta.shortLabel}</span>
                      {liab.linkedLoanId ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-accent">
                          <Link2 className="h-3 w-3" aria-hidden="true" />
                          Synced with Lending
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-fg-muted mt-0.5 tabular-nums">
                      {liab.interestRate > 0 ? `${liab.interestRate}% p.a.` : '0% interest'}
                      {liab.emi > 0
                        ? ` · EMI ${formatMoney(liab.emi, { currency: liab.currency })}/mo`
                        : ''}
                      {liab.lenderName ? ` · ${liab.lenderName}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 pl-5 sm:pl-0 shrink-0">
                  <div className="text-left sm:text-right">
                    <AmountText
                      minorUnits={liab.effectiveOutstandingMinor}
                      currency={liab.currency}
                      kind={liab.effectiveOutstandingMinor > 0 ? 'expense' : 'neutral'}
                      showSign={false}
                      className="text-sm font-semibold block"
                    />
                    <span className="text-[11px] text-fg-muted">Outstanding</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => props.onEditLiability(liab)}
                      aria-label={`Edit ${liab.name}`}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onDeleteLiability(liab)}
                      aria-label={`Delete ${liab.name}`}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

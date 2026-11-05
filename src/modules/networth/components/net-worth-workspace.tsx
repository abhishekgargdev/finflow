'use client';

import { AlertCircle, Plus, ShieldPlus } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { ChartSkeleton } from '@/components/ui/skeleton';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import type {
  LiabilityType,
  NetWorthHistoryRange,
  PhysicalAssetType,
} from '@/constants/networth';
import { formatMoney } from '@/lib/money';
import { useLoansListQuery } from '@/modules/loans/hooks';
import {
  useAssetsQuery,
  useCaptureNetWorthSnapshotMutation,
  useCreateAssetMutation,
  useCreateLiabilityMutation,
  useDeleteAssetMutation,
  useDeleteLiabilityMutation,
  useLiabilitiesQuery,
  useNetWorthHistoryQuery,
  useNetWorthSummaryQuery,
  useUpdateAssetMutation,
  useUpdateLiabilityMutation,
} from '@/modules/networth/hooks';
import type { AssetDTO, LiabilityDTO } from '@/modules/networth/schema';
import { AssetDetailDrawer } from './asset-detail-drawer';
import { AssetFormModal } from './asset-form-modal';
import { AssetsLiabilitiesLists } from './assets-liabilities-lists';
import { LiabilityFormModal } from './liability-form-modal';
import { NetWorthHero } from './net-worth-hero';

const NetWorthStackedChart = dynamic(
  () => import('./net-worth-stacked-chart').then((m) => m.NetWorthStackedChart),
  { ssr: false, loading: () => <ChartSkeleton heightClass="h-72" /> },
);

const NetWorthAllocationDonut = dynamic(
  () => import('./net-worth-allocation-donut').then((m) => m.NetWorthAllocationDonut),
  { ssr: false, loading: () => <ChartSkeleton heightClass="h-72" /> },
);

export function NetWorthWorkspace() {
  const [historyRange, setHistoryRange] = useState<NetWorthHistoryRange>('1y');
  const [assetSearch, setAssetSearch] = useState('');
  const [assetTypeFilter, setAssetTypeFilter] = useState<PhysicalAssetType | ''>('');
  const [liabilitySearch, setLiabilitySearch] = useState('');
  const [liabilityTypeFilter, setLiabilityTypeFilter] = useState<LiabilityType | ''>('');

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetDTO | null>(null);
  const [inspectingAssetId, setInspectingAssetId] = useState<string | null>(null);
  const [deletingAsset, setDeletingAsset] = useState<AssetDTO | null>(null);

  const [liabilityModalOpen, setLiabilityModalOpen] = useState(false);
  const [editingLiability, setEditingLiability] = useState<LiabilityDTO | null>(null);
  const [deletingLiability, setDeletingLiability] = useState<LiabilityDTO | null>(null);

  const summaryQuery = useNetWorthSummaryQuery();
  const historyQuery = useNetWorthHistoryQuery(historyRange);
  const assetsQuery = useAssetsQuery({
    limit: 50,
    search: assetSearch.trim() || undefined,
    type: assetTypeFilter || undefined,
  });
  const liabilitiesQuery = useLiabilitiesQuery({
    limit: 50,
    search: liabilitySearch.trim() || undefined,
    type: liabilityTypeFilter || undefined,
  });
  const borrowedLoansQuery = useLoansListQuery({ direction: 'borrowed', limit: 50 });

  const captureSnapshot = useCaptureNetWorthSnapshotMutation();
  const createAsset = useCreateAssetMutation();
  const updateAsset = useUpdateAssetMutation();
  const deleteAsset = useDeleteAssetMutation();
  const createLiability = useCreateLiabilityMutation();
  const updateLiability = useUpdateLiabilityMutation();
  const deleteLiability = useDeleteLiabilityMutation();

  const currency = summaryQuery.data?.currency ?? DEFAULT_CURRENCY;
  const assets = useMemo(() => assetsQuery.data?.items ?? [], [assetsQuery.data?.items]);
  const liabilities = useMemo(
    () => liabilitiesQuery.data?.items ?? [],
    [liabilitiesQuery.data?.items],
  );

  const inspectingAsset = useMemo(
    () => assets.find((a) => a.id === inspectingAssetId) ?? null,
    [assets, inspectingAssetId],
  );

  const borrowedLoanOptions = useMemo(
    () =>
      (borrowedLoansQuery.data?.items ?? [])
        .filter((loan) => loan.status !== 'closed' && loan.outstandingMinor > 0)
        .map((loan) => ({
          id: loan.id,
          label: `${loan.counterparty.name} (${formatMoney(loan.outstandingMinor, {
            currency: loan.currency,
          })} due)`,
        })),
    [borrowedLoansQuery.data?.items],
  );

  const staleCount = summaryQuery.data?.counts.assetsNeedingRevaluation ?? 0;

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Net Worth"
        description="Unified balance sheet combining liquid accounts, market investments, physical assets, liabilities, and borrowed loans."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditingLiability(null);
                setLiabilityModalOpen(true);
              }}
              leftIcon={<ShieldPlus className="h-4 w-4" />}
            >
              Add Liability
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingAsset(null);
                setAssetModalOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Asset
            </Button>
          </>
        }
      />

      {summaryQuery.isError ? (
        <ErrorState
          title="Unable to compute Net Worth"
          message={summaryQuery.error.message}
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <ErrorBoundary>
          <NetWorthHero
            summary={summaryQuery.data}
            loading={summaryQuery.isLoading}
            capturingSnapshot={captureSnapshot.isPending}
            onCaptureSnapshot={() => captureSnapshot.mutate()}
          />
        </ErrorBoundary>
      )}

      {staleCount > 0 && summaryQuery.data ? (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-warning/30 bg-warning/5 px-4 py-3 text-xs"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-fg">
            <AlertCircle className="h-4 w-4 text-warning shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              <strong>
                {staleCount} {staleCount === 1 ? 'asset has' : 'assets have'}
              </strong>{' '}
              not been revalued in over 6 months. Review valuations to keep your net worth trend accurate.
            </span>
          </div>
          {summaryQuery.data.staleAssets[0] ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setInspectingAssetId(summaryQuery.data!.staleAssets[0].id)}
            >
              Review {summaryQuery.data.staleAssets[0].name}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <ErrorBoundary>
            <NetWorthStackedChart
              history={historyQuery.data}
              range={historyRange}
              onRangeChange={setHistoryRange}
              loading={historyQuery.isLoading}
              error={historyQuery.isError ? historyQuery.error.message : null}
              onRetry={() => void historyQuery.refetch()}
            />
          </ErrorBoundary>
        </div>

        <div className="lg:col-span-5">
          <ErrorBoundary>
            <NetWorthAllocationDonut
              slices={summaryQuery.data?.allocation ?? []}
              totalAssetsMinor={summaryQuery.data?.breakdown.totalAssetsMinor ?? 0}
              currency={currency}
              loading={summaryQuery.isLoading}
              error={summaryQuery.isError ? summaryQuery.error.message : null}
              onRetry={() => void summaryQuery.refetch()}
            />
          </ErrorBoundary>
        </div>
      </div>

      <ErrorBoundary>
        <AssetsLiabilitiesLists
          assets={assets}
          assetsLoading={assetsQuery.isLoading}
          assetsError={assetsQuery.isError ? assetsQuery.error.message : null}
          onRetryAssets={() => void assetsQuery.refetch()}
          assetSearch={assetSearch}
          onAssetSearchChange={setAssetSearch}
          assetTypeFilter={assetTypeFilter}
          onAssetTypeFilterChange={setAssetTypeFilter}
          onAddAsset={() => {
            setEditingAsset(null);
            setAssetModalOpen(true);
          }}
          onInspectAsset={(asset) => setInspectingAssetId(asset.id)}
          onEditAsset={(asset) => {
            setEditingAsset(asset);
            setAssetModalOpen(true);
          }}
          onDeleteAsset={setDeletingAsset}
          liabilities={liabilities}
          liabilitiesLoading={liabilitiesQuery.isLoading}
          liabilitiesError={liabilitiesQuery.isError ? liabilitiesQuery.error.message : null}
          onRetryLiabilities={() => void liabilitiesQuery.refetch()}
          liabilitySearch={liabilitySearch}
          onLiabilitySearchChange={setLiabilitySearch}
          liabilityTypeFilter={liabilityTypeFilter}
          onLiabilityTypeFilterChange={setLiabilityTypeFilter}
          onAddLiability={() => {
            setEditingLiability(null);
            setLiabilityModalOpen(true);
          }}
          onEditLiability={(liab) => {
            setEditingLiability(liab);
            setLiabilityModalOpen(true);
          }}
          onDeleteLiability={setDeletingLiability}
        />
      </ErrorBoundary>

      <AssetFormModal
        open={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        currency={currency}
        editingAsset={editingAsset}
        submitting={createAsset.isPending || updateAsset.isPending}
        onCreate={async (input) => {
          await createAsset.mutateAsync(input);
        }}
        onUpdate={async (id, input) => {
          await updateAsset.mutateAsync({ id, input });
        }}
      />

      <LiabilityFormModal
        open={liabilityModalOpen}
        onClose={() => setLiabilityModalOpen(false)}
        currency={currency}
        editingLiability={editingLiability}
        borrowedLoans={borrowedLoanOptions}
        submitting={createLiability.isPending || updateLiability.isPending}
        onCreate={async (input) => {
          await createLiability.mutateAsync(input);
        }}
        onUpdate={async (id, input) => {
          await updateLiability.mutateAsync({ id, input });
        }}
      />

      <AssetDetailDrawer
        asset={inspectingAsset}
        onClose={() => setInspectingAssetId(null)}
        onEdit={(asset) => {
          setInspectingAssetId(null);
          setEditingAsset(asset);
          setAssetModalOpen(true);
        }}
        onDelete={(asset) => {
          setInspectingAssetId(null);
          setDeletingAsset(asset);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingAsset)}
        onClose={() => setDeletingAsset(null)}
        title="Remove non-market asset?"
        description={
          deletingAsset
            ? `"${deletingAsset.name}" will be removed from your net worth calculation. You can undo this immediately from the toast notification.`
            : ''
        }
        confirmLabel="Remove Asset"
        loading={deleteAsset.isPending}
        onConfirm={async () => {
          if (!deletingAsset) return;
          await deleteAsset.mutateAsync({ id: deletingAsset.id, name: deletingAsset.name });
          setDeletingAsset(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingLiability)}
        onClose={() => setDeletingLiability(null)}
        title="Remove liability?"
        description={
          deletingLiability
            ? `"${deletingLiability.name}" will be removed from your net worth liabilities. You can undo this immediately from the toast notification.`
            : ''
        }
        confirmLabel="Remove Liability"
        loading={deleteLiability.isPending}
        onConfirm={async () => {
          if (!deletingLiability) return;
          await deleteLiability.mutateAsync({
            id: deletingLiability.id,
            name: deletingLiability.name,
          });
          setDeletingLiability(null);
        }}
      />
    </div>
  );
}

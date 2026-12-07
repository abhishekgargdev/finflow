'use client';

import {
  AlertTriangle,
  Bell,
  Inbox,
  Layers,
  MoreHorizontal,
  Play,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import {
  ForbiddenState,
  MaintenanceState,
  NotFoundState,
  OfflineState,
} from '@/components/common/states';
import { VirtualizedList } from '@/components/common/virtualized-list';
import {
  BrandLoader,
  FormSubmitOverlay,
  InlineLoader,
  LoadMoreButton,
  ProcessingState,
  SectionLoader,
  UploadProgress,
  useRouteProgress,
} from '@/components/loaders';
import {
  AccountCardSkeleton,
  ArticleSkeleton,
  CalendarSkeleton,
  CardGridSkeleton,
  ChartCardSkeleton,
  ChatSkeleton,
  DataBoundary,
  DataTableSkeleton,
  DetailPageSkeleton,
  FormSkeleton,
  HeroSkeleton,
  ListItemSkeleton,
  ProfileSkeleton,
  SettingsSkeleton,
  Skeleton,
  StatCardSkeleton,
  TableSkeleton,
  TimelineSkeleton,
} from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { Popover } from '@/components/ui/popover';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/providers/confirm-provider';

type BoundaryMode = 'loading' | 'empty' | 'error' | 'success';

export function UiStatesGallery() {
  const { toast } = useToast();
  const { confirm, confirmTyped } = useConfirm();
  const routeProgress = useRouteProgress();

  const [showBrandPreview, setShowBrandPreview] = useState(false);
  const [boundaryMode, setBoundaryMode] = useState<BoundaryMode>('loading');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formOverlayActive, setFormOverlayActive] = useState(false);
  const [uploadPct, setUploadPct] = useState(64);
  const [lastConfirmResult, setLastConfirmResult] = useState<string>('None yet');

  const virtualRows = useMemo(
    () =>
      Array.from({ length: 250 }, (_, idx) => ({
        id: `row-${idx + 1}`,
        label: `Transaction #${idx + 1}`,
        amount: `₹${((idx + 1) * 145).toLocaleString('en-IN')}`,
      })),
    [],
  );

  const triggerPromiseToast = () => {
    void toast.promise(
      new Promise<{ count: number }>((resolve) =>
        setTimeout(() => resolve({ count: 14 }), 1400),
      ),
      {
        loading: 'Syncing ledger entries…',
        success: (res) => `Synced ${res.count} records successfully`,
        error: 'Sync failed',
      },
    );
  };

  return (
    <div className="min-h-dvh bg-canvas text-fg py-10 px-4 sm:px-6 lg:px-10">
      {showBrandPreview ? (
        <BrandLoader forceVisible onDismiss={() => setShowBrandPreview(false)} />
      ) : null}

      <div className="max-w-6xl mx-auto space-y-10">
        <header className="space-y-2 border-b border-line pb-6">
          <p className="text-xs font-mono uppercase tracking-wider text-accent">
            Development Showcase
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-fg">
            FinFlow Loading, Feedback & Dialog System
          </h1>
          <p className="text-sm text-fg-muted max-w-2xl">
            Every reusable loader, skeleton, overlay, confirmation dialog, toast, and boundary
            state in one interactive gallery. Not exposed in production.
          </p>
        </header>

        {/* 1. Interactive Dialogs, Overlays & Toasts */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-fg flex items-center gap-2">
            <Layers className="h-4 w-4 text-accent" aria-hidden="true" />
            1. Loaders, Confirm Dialogs, Overlays & Toasts
          </h2>
          <Card padding="lg" className="space-y-5">
            <div className="flex flex-wrap gap-2.5">
              <Button size="sm" onClick={() => setShowBrandPreview(true)}>
                Preview BrandLoader
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Play className="h-3.5 w-3.5" />}
                onClick={() => {
                  routeProgress.start();
                  window.setTimeout(() => routeProgress.done(), 1100);
                }}
              >
                Trigger RouteProgressBar
              </Button>
              <Button
                size="sm"
                variant="danger"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={async () => {
                  const accepted = await confirm({
                    title: 'Delete recurring bill?',
                    description: 'Future reminders for this bill will stop immediately.',
                    confirmLabel: 'Delete bill',
                    variant: 'danger',
                    consequences: [
                      'Existing recorded expenses remain intact in your ledger.',
                      'Bill moves to Trash for 30 days before auto-purge.',
                    ],
                  });
                  setLastConfirmResult(accepted ? 'Confirmed (danger)' : 'Cancelled');
                }}
              >
                useConfirm() Danger
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const accepted = await confirmTyped({
                    title: 'Wipe demo data?',
                    description: 'This permanently removes all demo entries from this workspace.',
                    confirmPhrase: 'WIPE',
                    confirmLabel: 'Wipe workspace',
                  });
                  setLastConfirmResult(accepted ? 'Confirmed (typed WIPE)' : 'Cancelled');
                }}
              >
                TypedConfirmDialog
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setSheetOpen(true)}>
                Open Filter Sheet
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setDrawerOpen(true)}>
                Open Drag Drawer
              </Button>
              <Popover
                trigger={
                  <Button size="sm" variant="outline">
                    Popover
                  </Button>
                }
              >
                <p className="text-sm font-semibold text-fg">Quick Account Filter</p>
                <p className="text-xs text-fg-muted mt-1">
                  Esc or outside click closes this floating surface cleanly.
                </p>
              </Popover>
              <DropdownMenu
                trigger={
                  <Button size="sm" variant="outline" leftIcon={<MoreHorizontal className="h-4 w-4" />}>
                    DropdownMenu
                  </Button>
                }
                items={[
                  {
                    id: 'notify',
                    label: 'Show Info Toast',
                    icon: <Bell className="h-4 w-4" />,
                    onSelect: () => toast({ variant: 'info', title: 'Info notification' }),
                  },
                  {
                    id: 'promise',
                    label: 'Run toast.promise()',
                    icon: <Sparkles className="h-4 w-4" />,
                    onSelect: triggerPromiseToast,
                  },
                  {
                    id: 'undo',
                    label: 'Delete with Undo Toast',
                    icon: <Trash2 className="h-4 w-4" />,
                    danger: true,
                    dividerBefore: true,
                    onSelect: () =>
                      toast({
                        variant: 'warning',
                        title: 'Item moved to Trash',
                        actionLabel: 'Undo',
                        onAction: () => toast({ variant: 'success', title: 'Restored item' }),
                      }),
                  },
                ]}
              />
              <Button size="sm" variant="glass" onClick={triggerPromiseToast}>
                toast.promise()
              </Button>
            </div>
            <p className="text-xs text-fg-muted">
              Last dialog result: <span className="font-mono text-fg">{lastConfirmResult}</span>
            </p>
          </Card>
        </section>

        {/* 2. DataBoundary 4-state switcher */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-fg">2. DataBoundary (4 Automatic States)</h2>
            <div className="flex flex-wrap gap-2">
              {(['loading', 'empty', 'error', 'success'] as const).map((mode) => (
                <Button
                  key={mode}
                  size="sm"
                  variant={boundaryMode === mode ? 'primary' : 'secondary'}
                  onClick={() => setBoundaryMode(mode)}
                >
                  {mode}
                </Button>
              ))}
            </div>
          </div>

          <DataBoundary
            isLoading={boundaryMode === 'loading'}
            delayMs={0}
            error={boundaryMode === 'error' ? new Error('Simulated 503 upstream timeout') : null}
            data={
              boundaryMode === 'success'
                ? [{ id: '1', label: 'HDFC Savings', balance: '₹1,42,500' }]
                : boundaryMode === 'empty'
                  ? []
                  : undefined
            }
            onRetry={() => setBoundaryMode('success')}
            skeleton={<AccountCardSkeleton />}
            empty={{
              icon: <Inbox className="h-5 w-5" />,
              title: 'No accounts connected yet',
              description: 'Add a bank, wallet, or cash account to track live balances.',
              actionLabel: 'Add sample account',
              onAction: () => setBoundaryMode('success'),
            }}
          >
            {(rows) => (
              <Card padding="lg" className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-fg">{rows[0]?.label}</p>
                  <p className="text-xs text-fg-muted">DataBoundary resolved cleanly</p>
                </div>
                <p className="text-lg font-semibold tabular-nums text-gain">{rows[0]?.balance}</p>
              </Card>
            )}
          </DataBoundary>
        </section>

        {/* 3. Inline, Section, Upload, Processing & FormSubmitOverlay */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-fg">3. Progress & Activity Indicators</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card padding="lg" className="space-y-4">
              <div className="flex flex-wrap items-center gap-5">
                <InlineLoader size="xs" label="Small sync" />
                <InlineLoader size="sm" label="Validating rules" />
                <InlineLoader size="md" label="Calculating XIRR" />
              </div>
              <UploadProgress
                fileName="bank-statement-fy26.xlsx"
                progress={uploadPct}
                onCancel={() => setUploadPct(0)}
              />
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => setUploadPct((p) => Math.min(100, p + 12))}>
                  +12%
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setUploadPct(25)}>
                  Reset
                </Button>
              </div>
              <LoadMoreButton hasMore loading={false} onClick={() => toast({ title: 'Loaded next page' })} />
            </Card>

            <div className="space-y-4">
              <ProcessingState
                title="Generating Annual Financial PDF"
                description="Aggregating 12 months of ledger entries across 4 accounts."
                steps={[
                  { id: '1', label: 'Running MongoDB aggregation pipelines', status: 'done' },
                  { id: '2', label: 'Rendering category and net-worth charts', status: 'active' },
                  { id: '3', label: 'Packaging downloadable PDF', status: 'pending' },
                ]}
                onCancel={() => toast({ variant: 'info', title: 'Job cancelled' })}
              />
              <Card padding="lg" className="relative space-y-3">
                <FormSubmitOverlay active={formOverlayActive} label="Saving preferences…" />
                <p className="text-sm font-medium text-fg">FormSubmitOverlay Demo</p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFormOverlayActive(true);
                    window.setTimeout(() => setFormOverlayActive(false), 1200);
                  }}
                >
                  Simulate 1.2s form submit
                </Button>
              </Card>
            </div>
          </div>
          <SectionLoader label="Centered drawer/panel loader" minHeightClass="min-h-[120px]" />
        </section>

        {/* 4. Special States */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-fg">4. Empty, Error & System States</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="No matching records"
              description="Try broadening your date range or clearing active filters."
              actionLabel="Clear filters"
              onAction={() => toast({ title: 'Filters cleared' })}
            />
            <ErrorState
              title="Sync timed out"
              message="The upstream pricing provider took longer than 15 seconds to respond."
              errorCode="EXTERNAL_SERVICE_ERROR"
              onRetry={() => toast({ variant: 'info', title: 'Retrying request…' })}
            />
            <NotFoundState />
            <ForbiddenState />
            <OfflineState onRetry={() => toast({ title: 'Checking connectivity…' })} />
            <MaintenanceState etaLabel="15 minutes" />
          </div>
        </section>

        {/* 5. VirtualizedList */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-fg">5. VirtualizedList (250 Windowed Rows)</h2>
          <Card padding="none" className="overflow-hidden">
            <VirtualizedList
              items={virtualRows}
              itemHeight={48}
              height={240}
              getKey={(item) => item.id}
              renderItem={(item) => (
                <div className="h-full px-4 flex items-center justify-between border-b border-line text-sm">
                  <span className="text-fg">{item.label}</span>
                  <span className="font-mono tabular-nums text-fg-secondary">{item.amount}</span>
                </div>
              )}
            />
          </Card>
        </section>

        {/* 6. Complete Skeleton Library Showcase */}
        <section className="space-y-6">
          <h2 className="text-lg font-semibold text-fg">6. Skeleton Library (All Primitives & Composed)</h2>

          <Card padding="lg" className="space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-fg-muted">Base Variants</p>
            <div className="flex flex-wrap items-center gap-4">
              <Skeleton variant="avatar" />
              <Skeleton variant="badge" />
              <Skeleton variant="button" />
              <Skeleton variant="title" className="w-48" />
            </div>
            <Skeleton variant="text" lines={3} />
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCardSkeleton />
            <AccountCardSkeleton />
            <ProfileSkeleton />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <ChartCardSkeleton variant="bar" />
            <ChartCardSkeleton variant="line" />
            <ChartCardSkeleton variant="donut" />
          </div>

          <TableSkeleton rows={4} columns={4} />
          <DataTableSkeleton rows={4} columns={4} />
          <CardGridSkeleton count={3} columns={3} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FormSkeleton fields={3} />
            <TimelineSkeleton items={4} />
          </div>
          <CalendarSkeleton />
          <ChatSkeleton />
          <SettingsSkeleton />
          <DetailPageSkeleton />
          <HeroSkeleton />
          <ArticleSkeleton />
          <Card padding="lg">
            <ListItemSkeleton />
            <ListItemSkeleton />
          </Card>
        </section>
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filter Ledger"
        description="Narrow results by account, category, or date window."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSheetOpen(false)}>
              Reset
            </Button>
            <Button onClick={() => setSheetOpen(false)}>Apply Filters</Button>
          </>
        }
      >
        <div className="flex items-center gap-2 text-sm text-fg-secondary">
          <SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>Sheet overlay ready for filter controls.</span>
        </div>
      </Sheet>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Record Details"
        description="Slide-over on desktop, drag-to-dismiss bottom sheet on mobile."
      >
        <div className="flex items-start gap-3 text-sm text-fg-secondary">
          <AlertTriangle className="h-4 w-4 text-accent mt-0.5 shrink-0" aria-hidden="true" />
          <p>Press Escape, click outside, or drag down on mobile to dismiss smoothly.</p>
        </div>
      </Drawer>
    </div>
  );
}

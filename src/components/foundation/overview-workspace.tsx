'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import {
  AmountText,
  CategoryBadge,
  ChartCard,
  ConfirmDialog,
  DataTable,
  ErrorBoundary,
  FileDropzone,
  PageHeader,
  StatCard,
  type DataTableColumn,
} from '@/components/common';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartSkeleton,
  DateRangePicker,
  Modal,
  Select,
  Switch,
  Tabs,
  useToast,
} from '@/components/ui';
import { CURRENCIES, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  SAMPLE_CASHFLOW_SERIES,
  SAMPLE_KPI_SUMMARY,
  SAMPLE_LEDGER_ROWS,
  type SampleLedgerRow,
} from '@/data/samples/foundation-sample';
import { formatDate, getDateRangePreset, type DateRangeValue } from '@/lib/date';
import { stagger, staggerItem } from '@/lib/motion';
import { useCurrency } from '@/providers/currency-provider';

const CashflowChart = dynamic(
  () => import('@/components/foundation/cashflow-chart').then((mod) => mod.CashflowChart),
  {
    ssr: false,
    loading: () => <ChartSkeleton heightClass="h-64" />,
  },
);

export function OverviewWorkspace() {
  const { currency, setCurrency } = useCurrency();
  const { toast } = useToast();

  const [dateRange, setDateRange] = useState<DateRangeValue>(() => getDateRangePreset('30d'));
  const [chartMode, setChartMode] = useState<'flow' | 'net'>('flow');
  const [compactAmounts, setCompactAmounts] = useState(false);
  const [rows, setRows] = useState<SampleLedgerRow[]>(() => [...SAMPLE_LEDGER_ROWS]);
  const [pendingDelete, setPendingDelete] = useState<SampleLedgerRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    setRows((prev) => prev.filter((item) => item.id !== removed.id));
    setPendingDelete(null);

    toast({
      variant: 'info',
      title: 'Entry moved to trash',
      description: removed.title,
      actionLabel: 'Undo',
      onAction: () => {
        setRows((prev) => [removed, ...prev]);
        toast({
          variant: 'success',
          title: 'Entry restored',
          description: removed.title,
        });
      },
    });
  };

  const columns: DataTableColumn<SampleLedgerRow>[] = useMemo(
    () => [
      {
        id: 'title',
        header: 'Description',
        accessor: (row) => (
          <div className="min-w-0">
            <p className="font-medium text-fg truncate">{row.title}</p>
            <p className="text-xs text-fg-muted mt-0.5">{row.account}</p>
          </div>
        ),
        sortValue: (row) => row.title.toLowerCase(),
      },
      {
        id: 'category',
        header: 'Category',
        accessor: (row) => <CategoryBadge categoryId={row.categoryId} compact />,
        sortValue: (row) => row.categoryId,
      },
      {
        id: 'date',
        header: 'Date',
        accessor: (row) => (
          <span className="text-fg-secondary tabular-nums whitespace-nowrap">
            {formatDate(row.occurredAt)}
          </span>
        ),
        sortValue: (row) => new Date(row.occurredAt).getTime(),
      },
      {
        id: 'status',
        header: 'Status',
        accessor: (row) => (
          <Badge variant={row.status === 'cleared' ? 'gain' : 'warning'}>
            {row.status === 'cleared' ? 'Cleared' : 'Pending'}
          </Badge>
        ),
        sortValue: (row) => row.status,
      },
      {
        id: 'amount',
        header: 'Amount',
        align: 'right',
        accessor: (row) => (
          <AmountText
            minorUnits={row.amountMinor}
            currency={currency}
            kind={row.type === 'income' ? 'income' : 'expense'}
            compact={compactAmounts}
          />
        ),
        sortValue: (row) => (row.type === 'income' ? row.amountMinor : -row.amountMinor),
      },
      {
        id: 'actions',
        header: '',
        align: 'right',
        hideOnMobileCard: true,
        accessor: (row) => (
          <button
            type="button"
            onClick={() => setPendingDelete(row)}
            aria-label={`Delete ${row.title}`}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ),
      },
    ],
    [currency, compactAmounts],
  );

  const currencyOptions = useMemo(
    () =>
      SUPPORTED_CURRENCY_CODES.map((code) => ({
        value: code,
        label: `${CURRENCIES[code].symbol} ${code} — ${CURRENCIES[code].name}`,
      })),
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Overview"
        description="Unified cash flow, balances, and recent ledger activity formatted in integer minor units."
        actions={
          <>
            <DateRangePicker value={dateRange} onChange={setDateRange} />
            <Button
              variant="secondary"
              onClick={() => setImportOpen(true)}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              Import
            </Button>
          </>
        }
      />

      {/* 4-Column KPI Strip */}
      <motion.section
        aria-label="Key metrics"
        variants={stagger}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <motion.div variants={staggerItem}>
          <StatCard
            label="Net Worth"
            value={SAMPLE_KPI_SUMMARY.netWorthMinor}
            currency={currency}
            deltaPercent={SAMPLE_KPI_SUMMARY.netWorthDelta}
            icon={<Wallet className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <StatCard
            label="Monthly Inflow"
            value={SAMPLE_KPI_SUMMARY.monthlyInflowMinor}
            currency={currency}
            deltaPercent={SAMPLE_KPI_SUMMARY.monthlyInflowDelta}
            icon={<ArrowDownLeft className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <StatCard
            label="Monthly Outflow"
            value={SAMPLE_KPI_SUMMARY.monthlyOutflowMinor}
            currency={currency}
            deltaPercent={SAMPLE_KPI_SUMMARY.monthlyOutflowDelta}
            icon={<ArrowUpRight className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <StatCard
            label="Savings Rate"
            value={SAMPLE_KPI_SUMMARY.savingsRatePercent}
            format="percent"
            deltaPercent={SAMPLE_KPI_SUMMARY.savingsRateDelta}
            icon={<PiggyBank className="h-4 w-4" />}
          />
        </motion.div>
      </motion.section>

      {/* Cash Flow Chart + Workspace Preferences */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2">
          <ErrorBoundary fallbackTitle="Cash flow chart unavailable">
            <ChartCard
              title="Cash Flow Trajectory"
              description="Six-month inflow versus outflow using exact minor-unit ledger aggregates."
              action={
                <Tabs
                  items={[
                    { id: 'flow', label: 'Inflow / Outflow' },
                    { id: 'net', label: 'Net Saved' },
                  ]}
                  activeId={chartMode}
                  onChange={(id) => setChartMode(id === 'net' ? 'net' : 'flow')}
                />
              }
              heightClass="h-72"
            >
              <CashflowChart
                data={SAMPLE_CASHFLOW_SERIES}
                currency={currency}
                mode={chartMode}
              />
            </ChartCard>
          </ErrorBoundary>
        </div>

        <Card variant="glass" padding="md" className="flex flex-col justify-between gap-5">
          <div>
            <CardHeader className="mb-3">
              <div>
                <CardTitle>Display Controls</CardTitle>
                <CardDescription>
                  Switch active currency and formatting preferences live across all widgets.
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="overview-currency" className="block text-xs font-medium text-fg-secondary">
                  Display Currency
                </label>
                <Select
                  id="overview-currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
                  options={currencyOptions}
                />
              </div>

              <div className="pt-2 border-t border-line">
                <Switch
                  id="compact-amounts"
                  checked={compactAmounts}
                  onCheckedChange={setCompactAmounts}
                  label="Compact ledger amounts"
                  description="Shorten large numbers (e.g. ₹1.6L) in table rows."
                />
              </div>
            </CardContent>
          </div>

          <div className="pt-4 border-t border-line flex items-center justify-between text-xs text-fg-muted">
            <span>Precision mode</span>
            <span className="font-medium text-fg tabular-nums">Integer minor units</span>
          </div>
        </Card>
      </section>

      {/* Interactive Responsive DataTable */}
      <section aria-label="Recent transactions">
        <ErrorBoundary fallbackTitle="Transaction table unavailable">
          <DataTable
            data={rows}
            columns={columns}
            rowKey={(row) => row.id}
            searchPlaceholder="Search description, account, or category..."
            searchPredicate={(row, q) =>
              row.title.toLowerCase().includes(q) ||
              row.account.toLowerCase().includes(q) ||
              row.categoryId.toLowerCase().includes(q)
            }
            filterOptions={[
              { value: 'all', label: 'All' },
              { value: 'income', label: 'Income' },
              { value: 'expense', label: 'Expense' },
            ]}
            filterPredicate={(row, filter) => row.type === filter}
            initialPageSize={5}
            mobileCardTitle={(row) => row.title}
            mobileCardSubtitle={(row) => `${row.account} · ${formatDate(row.occurredAt)}`}
            mobileCardRight={(row) => (
              <AmountText
                minorUnits={row.amountMinor}
                currency={currency}
                kind={row.type === 'income' ? 'income' : 'expense'}
                compact={compactAmounts}
              />
            )}
          />
        </ErrorBoundary>
      </section>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete ledger entry?"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.title}" from this view? You can undo immediately after.`
            : ''
        }
        confirmLabel="Delete"
      />

      {/* Statement Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setSelectedFiles([]);
        }}
        title="Import Bank Statement"
        description="Upload a CSV or Excel workbook to validate and map transactions."
        footer={
          <>
            <Button variant="ghost" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={selectedFiles.length === 0}
              onClick={() => {
                toast({
                  variant: 'success',
                  title: 'Statement queued for parsing',
                  description: selectedFiles.map((file) => file.name).join(', '),
                });
                setImportOpen(false);
                setSelectedFiles([]);
              }}
            >
              Continue
            </Button>
          </>
        }
      >
        <FileDropzone onFilesSelected={setSelectedFiles} />
      </Modal>
    </div>
  );
}

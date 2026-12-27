'use client';

import {
  ArrowRight,
  BarChart3,
  Bookmark,
  CalendarRange,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  Layers,
  PieChart,
  Pin,
  ReceiptText,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import {
  PREBUILT_REPORT_CATALOG,
  REPORT_CATEGORY_LABELS,
  type PrebuiltReportType,
} from '@/constants/reports';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { stagger, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { SavedReportDTO } from '../schema';

const REPORT_ICONS: Record<PrebuiltReportType, ReactNode> = {
  monthly_summary: <CalendarRange className="h-4 w-4 text-accent" />,
  annual_summary: <BarChart3 className="h-4 w-4 text-accent" />,
  category: <PieChart className="h-4 w-4 text-accent" />,
  cash_flow: <TrendingUp className="h-4 w-4 text-gain" />,
  net_worth: <Landmark className="h-4 w-4 text-gain" />,
  account: <Wallet className="h-4 w-4 text-accent" />,
  investment_performance: <Layers className="h-4 w-4 text-accent" />,
  loans_lending: <HandCoins className="h-4 w-4 text-amber-500" />,
  group_settlement: <Users className="h-4 w-4 text-accent" />,
  tax_helper: <ReceiptText className="h-4 w-4 text-gain" />,
};

export interface ReportGalleryProps {
  activeReportType: PrebuiltReportType | 'custom';
  activeSavedReportId: string | null;
  savedReports: readonly SavedReportDTO[];
  savedLoading: boolean;
  onSelectPrebuilt: (type: PrebuiltReportType) => void;
  onSelectSaved: (saved: SavedReportDTO) => void;
  onTogglePinSaved: (saved: SavedReportDTO) => void;
  onDeleteSaved: (saved: SavedReportDTO) => void;
  onOpenBuilder: () => void;
}

export function ReportGallery({
  activeReportType,
  activeSavedReportId,
  savedReports,
  savedLoading,
  onSelectPrebuilt,
  onSelectSaved,
  onTogglePinSaved,
  onDeleteSaved,
  onOpenBuilder,
}: ReportGalleryProps) {
  return (
    <div className="space-y-8">
      {/* Prebuilt Report Gallery */}
      <section aria-label="Prebuilt Financial Reports">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-fg">Prebuilt Reports</h2>
            <p className="text-xs text-fg-muted mt-0.5">
              10 Redis-cached financial statements powered by MongoDB aggregation pipelines.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenBuilder} className="self-start sm:self-auto shrink-0">
            Open Custom Builder
          </Button>
        </div>

        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3"
        >
          {PREBUILT_REPORT_CATALOG.map((item) => {
            const isActive = !activeSavedReportId && activeReportType === item.type;
            return (
              <motion.button
                key={item.type}
                type="button"
                variants={staggerItem}
                onClick={() => onSelectPrebuilt(item.type)}
                className={cn(
                  'group text-left rounded-xl border p-4 transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[136px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isActive
                    ? 'bg-surface border-accent shadow-sm'
                    : 'bg-surface/70 border-line hover:border-line-strong hover:bg-surface',
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="h-8 w-8 rounded-lg bg-surface-subtle flex items-center justify-center shrink-0">
                      {REPORT_ICONS[item.type]}
                    </span>
                    <span className="text-[11px] text-fg-muted truncate">
                      {REPORT_CATEGORY_LABELS[item.category]}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-fg leading-snug">{item.title}</h3>
                  <p className="text-xs text-fg-muted mt-1 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs mt-3 pt-2 border-t border-line/60">
                  <span className={cn('font-medium', isActive ? 'text-accent' : 'text-fg-secondary')}>
                    {isActive ? 'Viewing now' : 'Open report'}
                  </span>
                  <ArrowRight
                    className={cn(
                      'h-3.5 w-3.5 transition-transform',
                      isActive
                        ? 'text-accent translate-x-0.5'
                        : 'text-fg-muted group-hover:translate-x-0.5',
                    )}
                  />
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </section>

      {/* Saved Custom Reports */}
      <section aria-label="Saved Reports">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-base font-semibold text-fg">Saved Reports</h2>
            <span className="text-xs text-fg-muted tabular-nums">· {savedReports.length} saved</span>
          </div>
        </div>

        {savedLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : savedReports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="h-5 w-5 text-fg-muted mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-fg">No saved custom reports yet</p>
                <p className="text-xs text-fg-muted mt-0.5">
                  Configure custom groupings, metrics, and filters in the Report Builder and save them for 1-click access.
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={onOpenBuilder}>
              Build First Report
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedReports.map((saved) => {
              const isSelected = activeSavedReportId === saved.id;
              return (
                <div
                  key={saved.id}
                  className={cn(
                    'rounded-xl border p-4 transition-colors flex flex-col justify-between gap-3',
                    isSelected
                      ? 'bg-surface border-accent'
                      : 'bg-surface/70 border-line hover:border-line-strong',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSaved(saved)}
                    className="text-left cursor-pointer focus-visible:outline-none"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-fg truncate">{saved.name}</h3>
                      {saved.isPinned ? (
                        <span className="text-[11px] font-medium text-accent shrink-0">Pinned</span>
                      ) : null}
                    </div>
                    {saved.description ? (
                      <p className="text-xs text-fg-muted mt-1 line-clamp-1">{saved.description}</p>
                    ) : null}
                    <p className="text-[11px] text-fg-muted mt-2">
                      {saved.reportType.replace(/_/g, ' ')} · {saved.config.groupBy} ·{' '}
                      {saved.config.chartType}
                    </p>
                  </button>

                  <div className="flex items-center justify-between pt-2 border-t border-line/60">
                    <button
                      type="button"
                      onClick={() => onSelectSaved(saved)}
                      className="text-xs font-medium text-accent hover:underline cursor-pointer"
                    >
                      Run report
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onTogglePinSaved(saved)}
                        aria-label={saved.isPinned ? 'Unpin report' : 'Pin report'}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <Pin className={cn('h-3.5 w-3.5', saved.isPinned && 'text-accent')} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSaved(saved)}
                        aria-label="Delete saved report"
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-surface-subtle transition-colors cursor-pointer"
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
      </section>
    </div>
  );
}

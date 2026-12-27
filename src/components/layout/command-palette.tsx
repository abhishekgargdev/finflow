'use client';

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Clock,
  CornerDownLeft,
  Download,
  FileSpreadsheet,
  Keyboard,
  Loader2,
  Moon,
  RefreshCw,
  ScanLine,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { NavIcon } from '@/components/layout/nav-icon';
import { getVisibleNavItems } from '@/config/navigation';
import { ROUTES } from '@/constants/routes';
import { SEARCH_LIMITS } from '@/constants/search';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { fadeIn, scaleIn } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { SearchResultRow } from '@/modules/search/components';
import { useGlobalSearchQuery, useRecentSearches } from '@/modules/search/hooks';
import type { SearchResultItemDTO } from '@/modules/search/schema';
import { useTheme } from '@/providers/theme-provider';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onQuickAdd: (type: 'expense' | 'income') => void;
  onOpenShortcuts: () => void;
}

interface QuickActionEntry {
  kind: 'action';
  id: string;
  label: string;
  description: string;
  keywords: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
}

interface NavEntry {
  kind: 'nav';
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  run: () => void;
}

interface SearchHitEntry {
  kind: 'hit';
  id: string;
  item: SearchResultItemDTO;
  run: () => void;
}

type FlatPaletteOption = QuickActionEntry | NavEntry | SearchHitEntry;

/**
 * Global keyboard-first Command Palette (Ctrl/Cmd + K) combining live server-backed
 * search across transactions, accounts, categories, loans, holdings, groups, documents,
 * and pages with recent searches and quick financial actions.
 */
export function CommandPalette({
  open,
  onClose,
  onQuickAdd,
  onOpenShortcuts,
}: CommandPaletteProps) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { isInstallable, install } = usePWAInstall();
  const { totalCount, isOnline, syncNow } = useOfflineQueue();
  const { recent, addRecentSearch, removeRecentSearch, clearRecentSearches } = useRecentSearches();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, SEARCH_LIMITS.DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const handleClose = useCallback(() => {
    setQuery('');
    setDebouncedQuery('');
    setActiveIndex(0);
    onClose();
  }, [onClose]);

  const searchQuery = useGlobalSearchQuery(debouncedQuery, open);
  const isSearching = debouncedQuery.length >= SEARCH_LIMITS.MIN_QUERY_LENGTH;

  const quickActions = useMemo<QuickActionEntry[]>(() => {
    const actions: QuickActionEntry[] = [
      {
        kind: 'action',
        id: 'action-add-expense',
        label: 'Add Expense',
        description: 'Record a new expense (works offline too)',
        keywords: 'expense spend pay quick add cost debit',
        shortcut: 'Alt E',
        icon: <ArrowUpRight className="h-4 w-4 text-loss" aria-hidden="true" />,
        run: () => {
          handleClose();
          onQuickAdd('expense');
        },
      },
      {
        kind: 'action',
        id: 'action-add-income',
        label: 'Add Income',
        description: 'Log salary, freelance, dividend, or refund',
        keywords: 'income salary credit deposit quick add earn',
        shortcut: 'Alt I',
        icon: <ArrowDownLeft className="h-4 w-4 text-gain" aria-hidden="true" />,
        run: () => {
          handleClose();
          onQuickAdd('income');
        },
      },
      {
        kind: 'action',
        id: 'action-transfer',
        label: 'Transfer Between Accounts',
        description: 'Move funds atomically between your accounts',
        keywords: 'transfer move funds bank account self',
        icon: <ArrowLeftRight className="h-4 w-4 text-accent" aria-hidden="true" />,
        run: () => {
          handleClose();
          router.push(`${ROUTES.ACCOUNTS}?action=transfer`);
        },
      },
      {
        kind: 'action',
        id: 'action-import',
        label: 'Import Transactions (Excel / CSV)',
        description: 'Upload statements or spreadsheets with duplicate detection',
        keywords: 'import excel csv upload spreadsheet sheets backup',
        icon: <FileSpreadsheet className="h-4 w-4 text-accent" aria-hidden="true" />,
        run: () => {
          handleClose();
          router.push(ROUTES.IMPORT_EXPORT);
        },
      },
      {
        kind: 'action',
        id: 'action-scan-receipt',
        label: 'Scan Receipt / Smart Entry',
        description: 'Parse or attach a receipt in Expenses',
        keywords: 'receipt scan ocr bill photo smart parse',
        icon: <ScanLine className="h-4 w-4 text-fg-secondary" aria-hidden="true" />,
        run: () => {
          handleClose();
          router.push(`${ROUTES.EXPENSES}?action=scan-receipt`);
        },
      },
      {
        kind: 'action',
        id: 'action-ask-advisor',
        label: 'Ask FinFlow AI Advisor',
        description: 'Chat with your financial coach or run simulations',
        keywords: 'ai advisor chat coach insights simulate sip',
        icon: <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />,
        run: () => {
          handleClose();
          router.push(ROUTES.AI_ADVISOR);
        },
      },
      {
        kind: 'action',
        id: 'action-toggle-theme',
        label: resolvedTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        description: 'Toggle between deep navy dark mode and light theme',
        keywords: 'theme dark light appearance mode color',
        icon:
          resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-warning" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-accent" aria-hidden="true" />
          ),
        run: () => {
          toggleTheme();
          handleClose();
        },
      },
      {
        kind: 'action',
        id: 'action-shortcuts',
        label: 'View Keyboard Shortcuts',
        description: 'See all keyboard shortcuts and accessibility tips',
        keywords: 'keyboard shortcuts keys help a11y',
        shortcut: '?',
        icon: <Keyboard className="h-4 w-4 text-fg-secondary" aria-hidden="true" />,
        run: () => {
          handleClose();
          onOpenShortcuts();
        },
      },
    ];

    if (totalCount > 0 && isOnline) {
      actions.unshift({
        kind: 'action',
        id: 'action-sync-offline',
        label: `Sync ${totalCount} Offline ${totalCount === 1 ? 'Entry' : 'Entries'}`,
        description: 'Push queued IndexedDB transactions to your ledger now',
        keywords: 'offline sync queue indexeddb push',
        icon: <RefreshCw className="h-4 w-4 text-accent" aria-hidden="true" />,
        run: () => {
          handleClose();
          void syncNow({ includeFailed: true });
        },
      });
    }

    if (isInstallable) {
      actions.push({
        kind: 'action',
        id: 'action-install-pwa',
        label: 'Install FinFlow App (PWA)',
        description: 'Install standalone desktop or mobile app with offline mode',
        keywords: 'install pwa app home screen offline',
        icon: <Download className="h-4 w-4 text-gain" aria-hidden="true" />,
        run: () => {
          handleClose();
          void install();
        },
      });
    }

    return actions;
  }, [
    handleClose,
    install,
    isInstallable,
    isOnline,
    onOpenShortcuts,
    onQuickAdd,
    resolvedTheme,
    router,
    syncNow,
    toggleTheme,
    totalCount,
  ]);

  const matchingQuickActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quickActions;
    return quickActions.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q),
    );
  }, [query, quickActions]);

  const defaultNavItems = useMemo<NavEntry[]>(
    () =>
      getVisibleNavItems().map((item) => ({
        kind: 'nav',
        id: `nav-${item.id}`,
        label: item.label,
        href: item.href,
        icon: <NavIcon icon={item.icon} className="h-4 w-4 text-fg-secondary" />,
        run: () => {
          handleClose();
          router.push(item.href);
        },
      })),
    [handleClose, router],
  );

  const serverGroups = useMemo(() => {
    if (!isSearching || !searchQuery.data) return [];
    return searchQuery.data.groups.map((grp) => ({
      group: grp.group,
      label: grp.label,
      entries: grp.items.map((item): SearchHitEntry => ({
        kind: 'hit',
        id: `search-opt-${item.group}-${item.id}`,
        item,
        run: () => {
          addRecentSearch(debouncedQuery);
          handleClose();
          router.push(item.href);
        },
      })),
    }));
  }, [addRecentSearch, debouncedQuery, handleClose, isSearching, router, searchQuery.data]);

  const flatOptions = useMemo<FlatPaletteOption[]>(() => {
    if (!isSearching) {
      return [...matchingQuickActions, ...defaultNavItems];
    }
    return [...matchingQuickActions, ...serverGroups.flatMap((g) => g.entries)];
  }, [defaultNavItems, isSearching, matchingQuickActions, serverGroups]);

  const safeActiveIndex =
    flatOptions.length > 0 ? Math.min(activeIndex, flatOptions.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flatOptions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatOptions.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flatOptions.length > 0) {
        setActiveIndex((prev) => (prev - 1 + flatOptions.length) % flatOptions.length);
      }
    } else if (event.key === 'Enter' && flatOptions[safeActiveIndex]) {
      event.preventDefault();
      flatOptions[safeActiveIndex].run();
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-2.5 pt-[6vh] sm:p-4 sm:pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Global search and command palette"
        >
          <motion.div
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={handleClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            variants={scaleIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="glass-elevated relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-line-strong shadow-float"
          >
            <div className="flex h-14 items-center gap-3 border-b border-line px-4">
              {searchQuery.isFetching ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
              )}
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="command-palette-listbox"
                aria-activedescendant={flatOptions[safeActiveIndex]?.id}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search transactions, accounts, loans, holdings, docs, or run a command..."
                className="flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setDebouncedQuery('');
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="cursor-pointer rounded-lg p-1.5 text-fg-muted hover:bg-surface-subtle hover:text-fg"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
              <kbd className="hidden items-center rounded-md border border-line px-1.5 py-0.5 text-[10px] font-medium text-fg-muted sm:inline-flex">
                ESC
              </kbd>
            </div>

            <div
              id="command-palette-listbox"
              role="listbox"
              className="max-h-[62vh] space-y-3 overflow-y-auto p-2"
            >
              {!isSearching && recent.length > 0 ? (
                <div>
                  <div className="flex items-center justify-between px-3 py-1">
                    <p className="text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                      Recent Searches
                    </p>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="cursor-pointer text-[11px] text-fg-muted hover:text-fg"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2.5 py-1">
                    {recent.map((term) => (
                      <div
                        key={term}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle/80 text-xs text-fg"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(term);
                            setDebouncedQuery(term);
                            setActiveIndex(0);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 py-1 pr-1 pl-2.5 hover:text-accent"
                        >
                          <Clock className="h-3 w-3 text-fg-muted" aria-hidden="true" />
                          <span>{term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecentSearch(term)}
                          aria-label={`Remove ${term}`}
                          className="cursor-pointer py-1 pr-2 text-fg-muted hover:text-fg"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {matchingQuickActions.length > 0 ? (
                <div>
                  <p className="px-3 py-1 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                    Quick Actions
                  </p>
                  <div className="space-y-0.5">
                    {matchingQuickActions.map((item) => {
                      const idx = flatOptions.indexOf(item);
                      const active = idx === safeActiveIndex;
                      return (
                        <button
                          key={item.id}
                          id={item.id}
                          role="option"
                          aria-selected={active}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={item.run}
                          className={cn(
                            'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                            active ? 'bg-accent-soft text-fg' : 'text-fg hover:bg-surface-subtle',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-subtle">
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{item.label}</p>
                              <p className="truncate text-xs text-fg-muted">{item.description}</p>
                            </div>
                          </div>
                          {item.shortcut ? (
                            <kbd className="hidden shrink-0 items-center rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-fg-muted sm:inline-flex">
                              {item.shortcut}
                            </kbd>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {isSearching && searchQuery.isError ? (
                <div className="space-y-2 px-3 py-6 text-center">
                  <p className="text-xs text-loss">Search request failed. Check your connection.</p>
                  <button
                    type="button"
                    onClick={() => void searchQuery.refetch()}
                    className="cursor-pointer text-xs font-medium text-accent hover:underline"
                  >
                    Retry search
                  </button>
                </div>
              ) : null}

              {isSearching
                ? serverGroups.map((grp) => (
                    <div key={grp.group}>
                      <p className="px-3 py-1 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                        {grp.label}
                      </p>
                      <div className="space-y-0.5">
                        {grp.entries.map((entry) => {
                          const idx = flatOptions.indexOf(entry);
                          return (
                            <SearchResultRow
                              key={entry.id}
                              item={entry.item}
                              active={idx === safeActiveIndex}
                              onHover={() => setActiveIndex(idx)}
                              onSelect={entry.run}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))
                : null}

              {!isSearching ? (
                <div>
                  <p className="px-3 py-1 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                    Pages
                  </p>
                  <div className="space-y-0.5">
                    {defaultNavItems.map((item) => {
                      const idx = flatOptions.indexOf(item);
                      const active = idx === safeActiveIndex;
                      return (
                        <button
                          key={item.id}
                          id={item.id}
                          role="option"
                          aria-selected={active}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={item.run}
                          className={cn(
                            'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                            active ? 'bg-accent-soft text-fg' : 'text-fg hover:bg-surface-subtle',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {item.icon}
                            <span className="truncate text-sm font-medium">{item.label}</span>
                          </div>
                          <span className="hidden shrink-0 text-xs text-fg-muted sm:inline">
                            {item.href}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {isSearching &&
              !searchQuery.isFetching &&
              !searchQuery.isError &&
              flatOptions.length === 0 ? (
                <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
                  <IllustrationFrame size="sm" tone="info" floating={false}>
                    <Illustration name="searchNotFound" size="xs" decorative animated={false} />
                  </IllustrationFrame>
                  <p className="text-sm font-medium text-fg">
                    No matches for &ldquo;{debouncedQuery}&rdquo;
                  </p>
                  <p className="max-w-xs text-xs text-fg-muted">
                    Try searching a merchant, account name, stock symbol, loan counterparty, or
                    page.
                  </p>
                </div>
              ) : null}
            </div>

            <div className="hidden items-center justify-between border-t border-line bg-surface-subtle/40 px-4 py-2.5 text-[11px] text-fg-muted sm:flex">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border border-line px-1">↑</kbd>
                  <kbd className="rounded border border-line px-1">↓</kbd> Navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> Open
                </span>
              </div>
              <span className="tabular-nums">
                {isSearching && searchQuery.data
                  ? `${searchQuery.data.totalResults} matches · ${searchQuery.data.tookMs}ms`
                  : 'FinFlow Global Search'}
              </span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

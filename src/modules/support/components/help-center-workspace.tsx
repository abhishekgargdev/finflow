'use client';

import {
  Compass,
  FileText,
  Keyboard,
  LifeBuoy,
  MessageSquarePlus,
  Search,
  Sparkles,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { SUPPORT_EVENTS, type HelpCategory } from '@/constants/support';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/utils';
import type { DocCatalogEntry } from '@/modules/docs/catalog';
import { DocsHelpWorkspace } from '@/modules/docs/components/docs-help-workspace';
import type { DocHeading } from '@/modules/docs/reader';
import { useUpdateOnboardingMutation } from '@/modules/onboarding/hooks';
import { useHelpArticlesQuery, useHelpVoteMutation } from '../hooks';
import type { HelpArticlesResponseDTO } from '../schema';
import { HelpArticleReader } from './help-article-reader';

export interface HelpCenterWorkspaceProps {
  initialHelpData: HelpArticlesResponseDTO;
  initialSlug?: string;
  initialView?: 'help' | 'docs';
  docsCatalog: readonly DocCatalogEntry[];
  activeDocEntry: DocCatalogEntry;
  activeDocContent: string;
  activeDocHeadings: readonly DocHeading[];
}

export function HelpCenterSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-line pb-4">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-72 max-w-full rounded-xl" />
        <Skeleton className="h-10 w-24 rounded-xl" />
        <Skeleton className="h-10 w-28 rounded-xl" />
        <Skeleton className="h-10 w-24 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-[440px] rounded-2xl lg:col-span-4" />
        <Skeleton className="h-[560px] rounded-2xl lg:col-span-8" />
      </div>
    </div>
  );
}

export function HelpCenterWorkspace({
  initialHelpData,
  initialSlug,
  initialView = 'help',
  docsCatalog,
  activeDocEntry,
  activeDocContent,
  activeDocHeadings,
}: HelpCenterWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'help' | 'docs'>(initialView);
  const [searchInput, setSearchInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HelpCategory | undefined>(undefined);
  const [selectedSlug, setSelectedSlug] = useState<string | undefined>(
    initialSlug ?? initialHelpData.activeArticle?.slug,
  );

  const debouncedQuery = useDebounce(searchInput.trim(), 220);
  const isInitialParams = !debouncedQuery && !selectedCategory && !selectedSlug;

  const { data, isLoading, isError, refetch } = useHelpArticlesQuery(
    {
      q: debouncedQuery || undefined,
      category: selectedCategory,
      slug: selectedSlug,
    },
    { initialData: isInitialParams ? initialHelpData : undefined },
  );

  const voteMutation = useHelpVoteMutation();
  const updateOnboardingMutation = useUpdateOnboardingMutation({ silent: true });

  const articles = useMemo(() => data?.articles ?? [], [data?.articles]);
  const categories = data?.categories ?? initialHelpData.categories;
  const totalCount = data?.totalCount ?? initialHelpData.totalCount;

  const activeArticle = useMemo(() => {
    if (selectedSlug) {
      const fromFiltered = articles.find((item) => item.slug === selectedSlug);
      if (fromFiltered) return fromFiltered;
      if (data?.activeArticle?.slug === selectedSlug) return data.activeArticle;
    }
    return articles[0] ?? data?.activeArticle ?? null;
  }, [articles, data?.activeArticle, selectedSlug]);

  const dispatchSupportEvent = (eventName: string) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(eventName));
    }
  };

  const handleReplayTour = () => {
    updateOnboardingMutation.mutate({ replayTour: true });
    router.push(`${ROUTES.DASHBOARD}?tour=1`);
  };

  const handleSelectArticle = (slug: string) => {
    setSelectedSlug(slug);
    const params = new URLSearchParams();
    params.set('article', slug);
    router.replace(`${ROUTES.HELP}?${params.toString()}`, { scroll: false });
  };

  const mobileArticleOptions = useMemo(
    () =>
      articles.map((item) => ({
        value: item.slug,
        label: `${item.categoryLabel} · ${item.title}`,
      })),
    [articles],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help Center"
        description="Search practical guides for accounts, imports, AI advisor, investments, and security, or launch quick workspace tools."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <IllustrationFrame
              size="sm"
              tone="info"
              floating={false}
              className="mr-1 hidden md:inline-flex"
            >
              <Illustration name="helpGuide" size="xs" decorative animated={false} />
            </IllustrationFrame>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Compass className="h-4 w-4 text-accent" />}
              onClick={handleReplayTour}
            >
              Replay Tour
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Keyboard className="h-4 w-4" />}
              onClick={() => dispatchSupportEvent(SUPPORT_EVENTS.OPEN_SHORTCUTS)}
            >
              Shortcuts
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Sparkles className="h-4 w-4 text-accent" />}
              onClick={() => dispatchSupportEvent(SUPPORT_EVENTS.OPEN_WHATS_NEW)}
            >
              What&apos;s New
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<MessageSquarePlus className="h-4 w-4" />}
              onClick={() => dispatchSupportEvent(SUPPORT_EVENTS.OPEN_FEEDBACK)}
            >
              Send Feedback
            </Button>
          </div>
        }
      />

      {/* Mode switcher preserving existing technical docs */}
      <div
        role="tablist"
        aria-label="Help sections"
        className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'help'}
          onClick={() => setActiveTab('help')}
          className={cn(
            'inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm',
            activeTab === 'help'
              ? 'bg-accent-soft text-accent'
              : 'text-fg-muted hover:bg-surface-subtle hover:text-fg',
          )}
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          Help Center
          <span className="tabular-nums opacity-75">({totalCount})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'docs'}
          onClick={() => setActiveTab('docs')}
          className={cn(
            'inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm',
            activeTab === 'docs'
              ? 'bg-accent-soft text-accent'
              : 'text-fg-muted hover:bg-surface-subtle hover:text-fg',
          )}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          System Docs
          <span className="tabular-nums opacity-75">({docsCatalog.length})</span>
        </button>
      </div>

      {activeTab === 'docs' ? (
        <DocsHelpWorkspace
          catalog={docsCatalog}
          activeEntry={activeDocEntry}
          content={activeDocContent}
          headings={activeDocHeadings}
        />
      ) : (
        <div className="space-y-5">
          {/* Search & 6 Category Filters */}
          <div className="space-y-3.5 rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search help articles (e.g. XIRR, 2FA, credit card, Excel import, trash)..."
                  aria-label="Search help articles"
                  leftSlot={<Search className="h-4 w-4 text-fg-muted" aria-hidden="true" />}
                />
              </div>
              {searchInput || selectedCategory ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput('');
                    setSelectedCategory(undefined);
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter by category"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory(undefined)}
                className={cn(
                  'min-h-[36px] cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  !selectedCategory
                    ? 'border-accent/40 bg-accent-soft text-accent'
                    : 'border-line bg-transparent text-fg-muted hover:bg-surface-subtle hover:text-fg',
                )}
              >
                All <span className="ml-1 tabular-nums opacity-75">{totalCount}</span>
              </button>
              {categories.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(active ? undefined : cat.id)}
                    className={cn(
                      'min-h-[36px] cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-accent/40 bg-accent-soft text-accent'
                        : 'border-line bg-transparent text-fg-muted hover:bg-surface-subtle hover:text-fg',
                    )}
                  >
                    {cat.label} <span className="ml-1 tabular-nums opacity-75">{cat.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 states: Error, Loading, Empty, Success */}
          {isError ? (
            <ErrorState
              title="Could not load Help Center articles"
              message="Check your connection and try refreshing the article index."
              onRetry={() => void refetch()}
            />
          ) : isLoading && !data ? (
            <HelpCenterSkeleton />
          ) : articles.length === 0 ? (
            <EmptyState
              illustration="searchNotFound"
              illustrationTone="info"
              title="No matching articles"
              description={`No guides matched "${debouncedQuery || selectedCategory || ''}". Try another search term or send us a question directly.`}
              actionLabel="Reset search"
              onAction={() => {
                setSearchInput('');
                setSelectedCategory(undefined);
              }}
              secondaryActionLabel="Ask a question"
              onSecondaryAction={() => dispatchSupportEvent(SUPPORT_EVENTS.OPEN_FEEDBACK)}
            />
          ) : (
            <>
              <div className="lg:hidden">
                <Select
                  aria-label="Select help article"
                  value={activeArticle?.slug ?? articles[0]?.slug ?? ''}
                  onChange={(e) => handleSelectArticle(e.target.value)}
                  options={mobileArticleOptions}
                />
              </div>

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <aside
                  aria-label="Help articles list"
                  className="sticky top-20 hidden max-h-[calc(100dvh-7rem)] divide-y divide-line overflow-hidden overflow-y-auto rounded-2xl border border-line bg-surface lg:col-span-4 lg:block"
                >
                  {articles.map((article) => {
                    const isSelected = activeArticle?.slug === article.slug;
                    return (
                      <button
                        key={article.slug}
                        type="button"
                        onClick={() => handleSelectArticle(article.slug)}
                        className={cn(
                          'block w-full cursor-pointer px-4 py-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none focus-visible:ring-inset',
                          isSelected ? 'bg-accent-soft/70' : 'hover:bg-surface-subtle',
                        )}
                      >
                        <p
                          className={cn(
                            'text-sm leading-snug font-medium',
                            isSelected ? 'text-accent' : 'text-fg',
                          )}
                        >
                          {article.title}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg-muted">
                          {article.summary}
                        </p>
                        <p className="mt-1.5 text-[11px] text-fg-muted tabular-nums">
                          {article.categoryLabel} · {article.readMinutes} min read
                        </p>
                      </button>
                    );
                  })}
                </aside>

                <div className="min-w-0 lg:col-span-8">
                  {activeArticle ? (
                    <HelpArticleReader
                      article={activeArticle}
                      onSelectSlug={handleSelectArticle}
                      onVote={(slug, helpful) => voteMutation.mutate({ slug, helpful })}
                      isVoting={voteMutation.isPending}
                      onOpenFeedback={() => dispatchSupportEvent(SUPPORT_EVENTS.OPEN_FEEDBACK)}
                    />
                  ) : null}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

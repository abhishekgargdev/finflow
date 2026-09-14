'use client';

import { ChevronDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { FAQ_CATEGORIES, type FaqEntry } from '@/content/faq';
import { cn } from '@/lib/utils';

export interface FaqAccordionProps {
  items: readonly FaqEntry[];
  searchable?: boolean;
  showCategories?: boolean;
  className?: string;
}

export function FaqAccordion({
  items,
  searchable = false,
  showCategories = false,
  className,
}: FaqAccordionProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<(typeof FAQ_CATEGORIES)[number]>('All');
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat = activeCategory === 'All' || item.category === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, query, activeCategory]);

  return (
    <div className={cn('space-y-6', className)}>
      {searchable || showCategories ? (
        <div className="space-y-4">
          {searchable ? (
            <div className="max-w-lg">
              <label htmlFor="faq-search" className="sr-only">
                Search frequently asked questions
              </label>
              <Input
                id="faq-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search security, XIRR, Google Sheets, offline mode..."
                leftSlot={<Search className="h-4 w-4" />}
              />
            </div>
          ) : null}

          {showCategories ? (
            <div
              role="tablist"
              aria-label="Filter FAQ by topic"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FAQ_CATEGORIES.map((category) => {
                const active = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(category)}
                    className={cn(
                      'px-3.5 h-9 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      active
                        ? 'bg-accent text-accent-fg'
                        : 'bg-surface border border-line text-fg-secondary hover:text-fg hover:border-line-strong',
                    )}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface/60 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-fg">No matching questions found</p>
          <p className="text-xs text-fg-muted">
            Try a different keyword or reach out directly via our Contact page.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface/80 overflow-hidden">
          {filtered.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full px-5 sm:px-6 py-4 sm:py-5 text-left flex items-center justify-between gap-4 hover:bg-surface-subtle/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                >
                  <div className="space-y-1 min-w-0">
                    {showCategories ? (
                      <span className="block text-xs text-fg-muted">{item.category}</span>
                    ) : null}
                    <span className="block text-sm sm:text-base font-medium text-fg">
                      {item.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 text-fg-muted shrink-0 transition-transform duration-200',
                      isOpen && 'rotate-180 text-accent',
                    )}
                    aria-hidden="true"
                  />
                </button>
                {isOpen ? (
                  <div
                    id={panelId}
                    className="px-5 sm:px-6 pb-5 text-sm text-fg-secondary leading-relaxed"
                  >
                    {item.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

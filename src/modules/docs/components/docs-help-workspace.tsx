'use client';

import { BookOpen, Check, Compass, Copy, FileCode2, Play, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { PageHeader } from '@/components/common/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useUpdateOnboardingMutation } from '@/modules/onboarding/hooks';
import {
  resolveDocSlugFromRelativeHref,
  type DocCatalogEntry,
  type DocCategory,
} from '../catalog';
import type { DocHeading } from '../reader';

export interface DocsHelpWorkspaceProps {
  catalog: readonly DocCatalogEntry[];
  activeEntry: DocCatalogEntry;
  content: string;
  headings: readonly DocHeading[];
}

function headingIdFromChildren(children: ReactNode): string {
  const text = extractPlainText(children);
  return text
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function extractPlainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractPlainText(props?.children);
  }
  return '';
}

function isSafeExternalHref(href: string): boolean {
  try {
    const parsed = new URL(href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function CodeBlock({ className, children }: { className?: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const raw = extractPlainText(children).replace(/\n$/, '');
  const langMatch = /language-([a-z0-9_-]+)/i.exec(className ?? '');
  const language = langMatch?.[1] ?? 'text';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="my-4 rounded-xl border border-line bg-surface-subtle overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-line text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-[11px]">
          <FileCode2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          {language === 'mermaid' ? 'Mermaid Architecture Diagram' : language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg cursor-pointer px-2 py-1 rounded-md hover:bg-surface"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-gain" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs leading-relaxed font-mono text-fg">
        <code>{raw}</code>
      </pre>
    </div>
  );
}

export function DocsHelpSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 pb-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Skeleton className="lg:col-span-3 h-[420px] rounded-2xl" />
        <Skeleton className="lg:col-span-9 h-[560px] rounded-2xl" />
      </div>
    </div>
  );
}

export function DocsHelpWorkspace({
  catalog,
  activeEntry,
  content,
  headings,
}: DocsHelpWorkspaceProps) {
  const router = useRouter();
  const [filterQuery, setFilterQuery] = useState('');
  const updateOnboardingMutation = useUpdateOnboardingMutation({ silent: true });

  const handleReplayTour = () => {
    updateOnboardingMutation.mutate({ replayTour: true });
    router.push(`${ROUTES.DASHBOARD}?tour=1`);
  };

  const filteredCatalog = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.slug.includes(q),
    );
  }, [catalog, filterQuery]);

  const grouped = useMemo(() => {
    const categories: DocCategory[] = ['Core Guides', 'Module Reference'];
    return categories
      .map((category) => ({
        category,
        items: filteredCatalog.filter((item) => item.category === category),
      }))
      .filter((group) => group.items.length > 0);
  }, [filteredCatalog]);

  const mobileSelectOptions = useMemo(
    () =>
      catalog.map((item) => ({
        value: item.slug,
        label: `${item.category === 'Core Guides' ? 'Guide' : 'Module'} · ${item.title}`,
      })),
    [catalog],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Docs & Help"
        description="Browse FinFlow architecture, API endpoints, database schemas, AI safeguards, security practices, and module references."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Compass className="h-4 w-4 text-accent" />}
              onClick={handleReplayTour}
            >
              Replay Tour
            </Button>
            <Link
              href={ROUTES.ONBOARDING}
              className={buttonVariants({ variant: 'primary', size: 'sm' })}
            >
              <Play className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
              Guided Setup
            </Link>
          </div>
        }
      />

      <div className="lg:hidden">
        <Select
          aria-label="Choose documentation guide"
          value={activeEntry.slug}
          onChange={(e) => router.push(`${ROUTES.HELP}?doc=${encodeURIComponent(e.target.value)}`)}
          options={mobileSelectOptions}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="hidden lg:block lg:col-span-3 sticky top-6 rounded-2xl border border-line bg-surface p-4 space-y-4 max-h-[calc(100dvh-7rem)] overflow-y-auto">
          <Input
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter docs…"
            leftSlot={<Search className="h-4 w-4 text-fg-muted" aria-hidden="true" />}
          />

          <nav aria-label="Documentation index" className="space-y-5">
            {grouped.length === 0 ? (
              <p className="text-xs text-fg-muted px-2 py-4 text-center">
                No guides match &ldquo;{filterQuery}&rdquo;.
              </p>
            ) : (
              grouped.map((group) => (
                <div key={group.category} className="space-y-1">
                  <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                    {group.category}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const isActive = item.slug === activeEntry.slug;
                      return (
                        <li key={item.slug}>
                          <Link
                            href={`${ROUTES.HELP}?doc=${item.slug}`}
                            className={cn(
                              'block rounded-xl px-3 py-2 text-sm transition-colors',
                              isActive
                                ? 'bg-accent-soft text-accent font-medium'
                                : 'text-fg-muted hover:text-fg hover:bg-surface-subtle',
                            )}
                          >
                            {item.title}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </nav>
        </aside>

        <article className="lg:col-span-9 xl:col-span-7 rounded-2xl border border-line bg-surface p-6 sm:p-8 min-w-0">
          <div className="flex items-center gap-2 text-xs text-fg-muted pb-4 mb-6 border-b border-line">
            <BookOpen className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            <span>{activeEntry.category}</span>
            <span>·</span>
            <span className="font-mono">{activeEntry.relativePath}</span>
          </div>

          <div className="space-y-4 text-sm text-fg leading-relaxed break-words">
            <Markdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: ({ children }) => (
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg pb-2 border-b border-line">
                    {children}
                  </h1>
                ),
                h2: ({ children }) => {
                  const id = headingIdFromChildren(children);
                  return (
                    <h2
                      id={id}
                      className="scroll-mt-24 text-xl font-semibold tracking-tight text-fg pt-6 pb-1.5 border-b border-line/60"
                    >
                      {children}
                    </h2>
                  );
                },
                h3: ({ children }) => {
                  const id = headingIdFromChildren(children);
                  return (
                    <h3
                      id={id}
                      className="scroll-mt-24 text-base font-semibold text-fg pt-4"
                    >
                      {children}
                    </h3>
                  );
                },
                p: ({ children }) => (
                  <p className="text-sm text-fg/90 leading-7">{children}</p>
                ),
                ul: ({ children }) => (
                  <ul className="list-disc pl-5 space-y-1.5 text-fg/90">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal pl-5 space-y-1.5 text-fg/90">{children}</ol>
                ),
                li: ({ children }) => <li className="leading-6">{children}</li>,
                blockquote: ({ children }) => (
                  <blockquote className="border-l-2 border-accent pl-4 py-1 text-fg-muted italic bg-surface-subtle/40 rounded-r-lg">
                    {children}
                  </blockquote>
                ),
                hr: () => <hr className="border-line my-6" />,
                table: ({ children }) => (
                  <div className="my-4 overflow-x-auto rounded-xl border border-line">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      {children}
                    </table>
                  </div>
                ),
                thead: ({ children }) => (
                  <thead className="bg-surface-subtle text-fg font-medium">{children}</thead>
                ),
                th: ({ children }) => (
                  <th className="px-3.5 py-2.5 border-b border-line font-semibold whitespace-nowrap">
                    {children}
                  </th>
                ),
                td: ({ children }) => (
                  <td className="px-3.5 py-2.5 border-b border-line/60 align-top text-fg/90">
                    {children}
                  </td>
                ),
                pre: ({ children }) => <>{children}</>,
                code: ({ className, children }) => {
                  const isBlock = Boolean(className) || extractPlainText(children).includes('\n');
                  if (isBlock) {
                    return <CodeBlock className={className}>{children}</CodeBlock>;
                  }
                  return (
                    <code className="px-1.5 py-0.5 rounded-md bg-surface-subtle font-mono text-xs text-accent">
                      {children}
                    </code>
                  );
                },
                a: ({ href, children }) => {
                  const rawHref = href ?? '';
                  if (rawHref.startsWith('#')) {
                    return (
                      <a href={rawHref} className="text-accent hover:underline font-medium">
                        {children}
                      </a>
                    );
                  }
                  const mappedSlug = resolveDocSlugFromRelativeHref(rawHref);
                  if (mappedSlug) {
                    return (
                      <Link
                        href={`${ROUTES.HELP}?doc=${mappedSlug}`}
                        className="text-accent hover:underline font-medium"
                      >
                        {children}
                      </Link>
                    );
                  }
                  if (isSafeExternalHref(rawHref)) {
                    return (
                      <a
                        href={rawHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent hover:underline font-medium"
                      >
                        {children}
                      </a>
                    );
                  }
                  return <span className="text-fg-muted">{children}</span>;
                },
              }}
            >
              {content}
            </Markdown>
          </div>
        </article>

        <aside className="hidden xl:block xl:col-span-2 sticky top-6 rounded-2xl border border-line bg-surface p-4 max-h-[calc(100dvh-7rem)] overflow-y-auto">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted mb-2.5">
            On This Page
          </p>
          {headings.length === 0 ? (
            <p className="text-xs text-fg-muted">No subheadings.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {headings.map((h) => (
                <li key={h.id} className={cn(h.level === 3 && 'pl-3')}>
                  <a
                    href={`#${h.id}`}
                    className="block text-fg-muted hover:text-accent transition-colors leading-snug"
                  >
                    {h.text}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

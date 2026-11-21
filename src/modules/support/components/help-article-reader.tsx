'use client';

import { ArrowRight, BookOpen, Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { HelpArticleDetailDTO } from '../schema';

export interface HelpArticleReaderProps {
  article: HelpArticleDetailDTO;
  onSelectSlug: (slug: string) => void;
  onVote: (slug: string, helpful: boolean) => void;
  isVoting: boolean;
  onOpenFeedback: () => void;
}

function isSafeExternalHref(href: string): boolean {
  try {
    const parsed = new URL(href);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

export function HelpArticleReader({
  article,
  onSelectSlug,
  onVote,
  isVoting,
  onOpenFeedback,
}: HelpArticleReaderProps) {
  const totalVotes = article.helpfulCount + article.notHelpfulCount;

  return (
    <article className="rounded-2xl border border-line bg-surface p-5 sm:p-8 min-w-0 space-y-6">
      {/* Unboxed metadata header */}
      <header className="pb-5 border-b border-line space-y-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-medium text-accent">
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {article.categoryLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>{article.readMinutes} min read</span>
          <span aria-hidden="true">·</span>
          <span>Updated {article.updatedAt}</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-fg">
          {article.title}
        </h2>
        <p className="text-sm text-fg-muted leading-relaxed">{article.summary}</p>
      </header>

      {/* Safe Markdown body */}
      <div className="space-y-4 text-sm text-fg leading-relaxed break-words">
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: () => null,
            h2: ({ children }) => (
              <h3 className="text-lg font-semibold tracking-tight text-fg pt-4 pb-1 border-b border-line/60">
                {children}
              </h3>
            ),
            h3: ({ children }) => (
              <h4 className="text-base font-semibold text-fg pt-3">{children}</h4>
            ),
            p: ({ children }) => <p className="text-sm text-fg/90 leading-7">{children}</p>,
            ul: ({ children }) => (
              <ul className="list-disc pl-5 space-y-1.5 text-fg/90">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="list-decimal pl-5 space-y-1.5 text-fg/90">{children}</ol>
            ),
            li: ({ children }) => <li className="leading-6">{children}</li>,
            blockquote: ({ children }) => (
              <blockquote className="rounded-xl border border-line bg-surface-subtle/60 px-4 py-3 text-xs sm:text-sm text-fg-muted">
                {children}
              </blockquote>
            ),
            code: ({ children }) => (
              <code className="px-1.5 py-0.5 rounded-md bg-surface-subtle font-mono text-xs text-accent">
                {children}
              </code>
            ),
            a: ({ href, children }) => {
              const rawHref = href ?? '';
              if (rawHref.startsWith('/')) {
                return (
                  <Link href={rawHref} className="text-accent hover:underline font-medium">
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
          {article.content}
        </Markdown>
      </div>

      {/* Was this helpful? vote bar */}
      <section
        aria-label="Article helpfulness feedback"
        className="pt-5 border-t border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-fg">Was this article helpful?</p>
          <p className="text-xs text-fg-muted tabular-nums">
            {totalVotes > 0
              ? `${article.helpfulCount} of ${totalVotes} found this helpful`
              : 'Your vote helps us keep FinFlow guides clear and accurate.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={article.userVote === 'yes' ? 'primary' : 'secondary'}
            disabled={isVoting}
            aria-pressed={article.userVote === 'yes'}
            leftIcon={
              article.userVote === 'yes' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <ThumbsUp className="h-3.5 w-3.5" />
              )
            }
            onClick={() => onVote(article.slug, true)}
          >
            Yes{article.helpfulCount > 0 ? ` (${article.helpfulCount})` : ''}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={article.userVote === 'no' ? 'primary' : 'secondary'}
            disabled={isVoting}
            aria-pressed={article.userVote === 'no'}
            leftIcon={<ThumbsDown className="h-3.5 w-3.5" />}
            onClick={() => onVote(article.slug, false)}
          >
            No{article.notHelpfulCount > 0 ? ` (${article.notHelpfulCount})` : ''}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onOpenFeedback}>
            Suggest an edit
          </Button>
        </div>
      </section>

      {/* Related articles */}
      {article.related.length > 0 ? (
        <section aria-label="Related help articles" className="pt-5 border-t border-line space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
            Related articles
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {article.related.map((related) => (
              <button
                key={related.slug}
                type="button"
                onClick={() => onSelectSlug(related.slug)}
                className={cn(
                  'group text-left rounded-xl border border-line px-4 py-3 transition-colors cursor-pointer',
                  'hover:border-line-strong hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-fg group-hover:text-accent transition-colors leading-snug">
                    {related.title}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 text-fg-muted group-hover:text-accent shrink-0 mt-0.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-xs text-fg-muted tabular-nums">
                  {related.categoryLabel} · {related.readMinutes} min read
                </p>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}

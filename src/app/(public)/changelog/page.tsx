import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { MarkdownArticle, SectionHeader } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { getAllChangelogEntries } from '@/content/publications';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Changelog — Product Releases & Updates',
    description:
      'Track every FinFlow release across PWA offline capture, Google Sheets sync, AI advisor upgrades, Document Vault, and security hardening.',
    path: ROUTES.CHANGELOG,
    ogSection: 'Changelog',
  });
}

export default function ChangelogIndexPage() {
  const entries = getAllChangelogEntries();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
      <SectionHeader
        as="h1"
        kicker="Release History"
        title="What’s new in FinFlow."
        description="Chronological product updates, security improvements, and new modules."
      />

      <div className="space-y-8">
        {entries.map((entry) => (
          <article
            key={entry.slug}
            className="rounded-2xl border border-line bg-surface/80 p-6 sm:p-8 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted">
                <span className="font-semibold text-accent tabular-nums">{entry.version}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={entry.releasedAt}>{entry.releasedAt}</time>
                <span aria-hidden="true">·</span>
                <span>{entry.category}</span>
              </div>
              <Link
                href={`${ROUTES.CHANGELOG}/${entry.slug}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                Permalink
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-fg">
                <Link
                  href={`${ROUTES.CHANGELOG}/${entry.slug}`}
                  className="hover:text-accent transition-colors"
                >
                  {entry.title}
                </Link>
              </h2>
              <p className="text-sm text-fg-secondary leading-relaxed">{entry.summary}</p>
            </div>

            <MarkdownArticle content={entry.content} />
          </article>
        ))}
      </div>
    </div>
  );
}

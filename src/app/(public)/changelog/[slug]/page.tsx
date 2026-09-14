import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MarkdownArticle } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { getAllChangelogEntries, getChangelogEntryBySlug } from '@/content/publications';
import { buildPageMetadata } from '@/lib/seo';

export function generateStaticParams() {
  return getAllChangelogEntries().map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getChangelogEntryBySlug(slug);
  if (!entry) {
    return buildPageMetadata({
      title: 'Release not found',
      description: 'Requested changelog entry could not be found.',
      path: `${ROUTES.CHANGELOG}/${slug}`,
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: `${entry.version} — ${entry.title}`,
    description: entry.summary,
    path: `${ROUTES.CHANGELOG}/${entry.slug}`,
    ogSection: 'Changelog',
    type: 'article',
    publishedTime: entry.releasedAt,
  });
}

export default async function ChangelogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const entry = getChangelogEntryBySlug(slug);
  if (!entry) {
    notFound();
  }

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-8">
      <div className="space-y-4 border-b border-line pb-8">
        <Link
          href={ROUTES.CHANGELOG}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Changelog
        </Link>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted">
          <span className="font-semibold text-accent tabular-nums">{entry.version}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={entry.releasedAt}>{entry.releasedAt}</time>
          <span aria-hidden="true">·</span>
          <span>{entry.category}</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-fg [text-wrap:balance]">
          {entry.title}
        </h1>
        <p className="text-base text-fg-secondary leading-relaxed">{entry.summary}</p>
      </div>

      <MarkdownArticle content={entry.content} />
    </article>
  );
}

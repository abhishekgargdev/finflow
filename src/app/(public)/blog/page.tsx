import { ArrowRight, Rss } from 'lucide-react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { NewsletterForm, SectionHeader } from '@/components/public';
import { AppImage } from '@/components/ui/app-image';
import { BLOG_COVER_BY_SLUG, IMAGE_MANIFEST } from '@/constants/images';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { getAllBlogPosts } from '@/content/publications';
import { buildPageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Blog — Engineering & Personal Finance Guides',
    description:
      'Deep dives on integer minor-unit ledgers, portfolio XIRR calculations, offline-first PWAs, and private personal finance workflows.',
    path: ROUTES.BLOG,
    ogSection: 'Blog',
  });
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string }>;
}) {
  const { tag: activeTag } = await searchParams;
  const allPosts = getAllBlogPosts();
  const allTags = Array.from(new Set(allPosts.flatMap((post) => post.tags))).sort();
  const filteredPosts = activeTag
    ? allPosts.filter((post) =>
        post.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase()),
      )
    : allPosts;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-8">
          <SectionHeader
            as="h1"
            kicker="FinFlow Journal"
            title="Engineering notes and practical personal finance guides."
            description="How we build trustworthy accounting systems, XIRR calculators, and offline-capable web software."
            action={
              <a
                href={API_ROUTES.BLOG_RSS}
                className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
              >
                <Rss className="h-4 w-4" aria-hidden="true" />
                RSS Feed
              </a>
            }
          />
        </div>
        <div className="md:col-span-4 flex justify-start md:justify-end">
          <IllustrationFrame size="md" tone="accent">
            <Illustration name="reports" alt="FinFlow engineering journal articles" size="lg" />
          </IllustrationFrame>
        </div>
      </div>

      {/* Interactive Tag Filter */}
      <nav aria-label="Filter articles by tag" className="flex flex-wrap items-center gap-2">
        <Link
          href={ROUTES.BLOG}
          className={cn(
            'px-3.5 h-9 rounded-lg text-xs font-medium inline-flex items-center transition-colors',
            !activeTag
              ? 'bg-accent text-accent-fg'
              : 'border border-line bg-surface text-fg-secondary hover:text-fg',
          )}
        >
          All posts
        </Link>
        {allTags.map((tag) => {
          const isSelected = activeTag?.toLowerCase() === tag.toLowerCase();
          return (
            <Link
              key={tag}
              href={`${ROUTES.BLOG}?tag=${encodeURIComponent(tag)}`}
              className={cn(
                'px-3.5 h-9 rounded-lg text-xs font-medium inline-flex items-center transition-colors',
                isSelected
                  ? 'bg-accent text-accent-fg'
                  : 'border border-line bg-surface text-fg-secondary hover:text-fg',
              )}
            >
              {tag}
            </Link>
          );
        })}
      </nav>

      {/* Posts List with Blog Cover Visuals */}
      <div className="divide-y divide-line border-y border-line">
        {filteredPosts.map((post) => {
          const coverKey = BLOG_COVER_BY_SLUG[post.slug] ?? 'blogLedgerCover';
          const coverAlt = IMAGE_MANIFEST[coverKey].alt;
          return (
            <article
              key={post.slug}
              className="py-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center"
            >
              <Link
                href={`${ROUTES.BLOG}/${post.slug}`}
                className="md:col-span-4 block group"
                aria-label={`Read ${post.title}`}
              >
                <AppImage
                  imageKey={coverKey}
                  cloudinaryPublicId={post.coverPublicId ?? undefined}
                  cloudinaryCrop="fill"
                  cloudinaryGravity="auto"
                  alt={coverAlt}
                  sizes="(max-width: 768px) 100vw, 320px"
                  className="transition-transform duration-300 group-hover:scale-[1.01]"
                />
              </Link>

              <div className="md:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted">
                  <time dateTime={post.publishedAt}>{post.publishedAt}</time>
                  <span aria-hidden="true">·</span>
                  <span>{post.readingTimeMinutes} min read</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.tags.join(' / ')}</span>
                </div>

                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-fg">
                  <Link
                    href={`${ROUTES.BLOG}/${post.slug}`}
                    className="hover:text-accent transition-colors"
                  >
                    {post.title}
                  </Link>
                </h2>

                <p className="text-sm sm:text-base text-fg-secondary leading-relaxed max-w-3xl">
                  {post.excerpt}
                </p>

                <div className="pt-1">
                  <Link
                    href={`${ROUTES.BLOG}/${post.slug}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                  >
                    Read article
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <section className="rounded-2xl border border-line bg-surface/75 p-6 sm:p-8 max-w-2xl space-y-3">
        <h2 className="text-base font-semibold text-fg">Subscribe to new articles</h2>
        <p className="text-xs sm:text-sm text-fg-secondary">
          Get notified when we publish engineering deep dives and FinFlow releases.
        </p>
        <NewsletterForm source="blog" />
      </section>
    </div>
  );
}

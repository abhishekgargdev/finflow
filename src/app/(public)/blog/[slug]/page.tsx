import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CtaBand, MarkdownArticle } from '@/components/public';
import { AppImage } from '@/components/ui/app-image';
import { BLOG_COVER_BY_SLUG, IMAGE_MANIFEST } from '@/constants/images';
import { ROUTES } from '@/constants/routes';
import { getAllBlogPosts, getBlogPostBySlug } from '@/content/publications';
import { buildPageMetadata } from '@/lib/seo';

export function generateStaticParams() {
  return getAllBlogPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    return buildPageMetadata({
      title: 'Article not found',
      description: 'Requested blog article could not be found.',
      path: `${ROUTES.BLOG}/${slug}`,
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: post.title,
    description: post.excerpt,
    path: `${ROUTES.BLOG}/${post.slug}`,
    ogSection: 'Blog',
    coverPublicId: post.coverPublicId,
    ogPublicId: post.ogPublicId,
    type: 'article',
    publishedTime: post.publishedAt,
  });
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    notFound();
  }

  const coverKey = BLOG_COVER_BY_SLUG[post.slug] ?? 'blogLedgerCover';
  const coverAlt = IMAGE_MANIFEST[coverKey].alt;

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-10">
      <div className="space-y-4 border-b border-line pb-8">
        <Link
          href={ROUTES.BLOG}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Blog
        </Link>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted">
          <time dateTime={post.publishedAt}>{post.publishedAt}</time>
          <span aria-hidden="true">·</span>
          <span>{post.author}</span>
          <span aria-hidden="true">·</span>
          <span>{post.readingTimeMinutes} min read</span>
          {post.tags.length > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{post.tags.join(' / ')}</span>
            </>
          ) : null}
        </div>

        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-fg [text-wrap:balance]">
          {post.title}
        </h1>
        <p className="text-base text-fg-secondary leading-relaxed">{post.excerpt}</p>
      </div>

      <AppImage
        imageKey={coverKey}
        cloudinaryPublicId={post.coverPublicId ?? undefined}
        cloudinaryCrop="fill"
        cloudinaryGravity="auto"
        alt={coverAlt}
        sizes="(max-width: 768px) 100vw, 768px"
        priority
      />

      <MarkdownArticle content={post.content} />

      <div className="pt-8 border-t border-line">
        <CtaBand
          title="Put these systems to work on your own ledger."
          description="Start free with FinFlow for multi-currency tracking, XIRR analytics, and offline PWA capture."
          primaryCta={{ label: 'Get started free', href: ROUTES.SIGNUP }}
          secondaryCta={{ label: 'Read more articles', href: ROUTES.BLOG }}
        />
      </div>
    </article>
  );
}

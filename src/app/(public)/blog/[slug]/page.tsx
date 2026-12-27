import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CtaBand, MarkdownArticle } from '@/components/public';
import { AppImage } from '@/components/ui/app-image';
import { BLOG_COVER_BY_SLUG, IMAGE_MANIFEST } from '@/constants/images';
import { ROUTES } from '@/constants/routes';
import { getAllBlogPosts, getBlogPostBySlug } from '@/content/publications';
import { buildBreadcrumbJsonLd, buildPageMetadata, getSiteUrl, serializeJsonLd } from '@/lib/seo';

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

export default async function BlogArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    notFound();
  }

  const coverKey = BLOG_COVER_BY_SLUG[post.slug] ?? 'blogLedgerCover';
  const coverAlt = IMAGE_MANIFEST[coverKey].alt;
  const siteUrl = getSiteUrl();
  const articleJsonLd = serializeJsonLd({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
    author: { '@type': 'Organization', name: 'FinFlow' },
    publisher: {
      '@type': 'Organization',
      name: 'FinFlow',
      logo: { '@type': 'ImageObject', url: `${siteUrl}/pwa-512x512.png` },
    },
    mainEntityOfPage: `${siteUrl}${ROUTES.BLOG}/${post.slug}`,
    image: `${siteUrl}${IMAGE_MANIFEST[coverKey].src ?? '/og-image.jpg'}`,
  });
  const breadcrumbJsonLd = serializeJsonLd(
    buildBreadcrumbJsonLd([
      { name: 'Home', path: ROUTES.HOME },
      { name: 'Blog', path: ROUTES.BLOG },
      { name: post.title, path: `${ROUTES.BLOG}/${post.slug}` },
    ]),
  );

  return (
    <article className="mx-auto max-w-3xl space-y-10 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleJsonLd }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }} />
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

        <h1 className="text-3xl font-semibold tracking-tight [text-wrap:balance] text-fg sm:text-4xl">
          {post.title}
        </h1>
        <p className="text-base leading-relaxed text-fg-secondary">{post.excerpt}</p>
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

      <div className="border-t border-line pt-8">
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

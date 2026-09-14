import type { MetadataRoute } from 'next';
import { getAllBlogPosts, getAllChangelogEntries } from '@/content/publications';
import { isPricingEnabled } from '@/content/site';
import { ROUTES } from '@/constants/routes';
import { getSiteUrl } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticPages: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
    { path: ROUTES.HOME, priority: 1.0, changeFrequency: 'weekly' },
    { path: ROUTES.FEATURES, priority: 0.9, changeFrequency: 'weekly' },
    { path: ROUTES.HOW_IT_WORKS, priority: 0.85, changeFrequency: 'monthly' },
    ...(isPricingEnabled()
      ? [{ path: ROUTES.PRICING, priority: 0.85, changeFrequency: 'monthly' as const }]
      : []),
    { path: ROUTES.SECURITY, priority: 0.85, changeFrequency: 'monthly' },
    { path: ROUTES.ABOUT, priority: 0.7, changeFrequency: 'monthly' },
    { path: ROUTES.FAQ, priority: 0.8, changeFrequency: 'weekly' },
    { path: ROUTES.CONTACT, priority: 0.7, changeFrequency: 'monthly' },
    { path: ROUTES.BLOG, priority: 0.8, changeFrequency: 'weekly' },
    { path: ROUTES.CHANGELOG, priority: 0.75, changeFrequency: 'weekly' },
    { path: ROUTES.PRIVACY, priority: 0.4, changeFrequency: 'yearly' },
    { path: ROUTES.TERMS, priority: 0.4, changeFrequency: 'yearly' },
    { path: ROUTES.COOKIES, priority: 0.4, changeFrequency: 'yearly' },
  ];

  const blogEntries: MetadataRoute.Sitemap = getAllBlogPosts().map((post) => ({
    url: `${siteUrl}${ROUTES.BLOG}/${post.slug}`,
    lastModified: new Date(post.publishedAt),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  const changelogEntries: MetadataRoute.Sitemap = getAllChangelogEntries().map((entry) => ({
    url: `${siteUrl}${ROUTES.CHANGELOG}/${entry.slug}`,
    lastModified: new Date(entry.releasedAt),
    changeFrequency: 'monthly',
    priority: 0.65,
  }));

  return [
    ...staticPages.map((page) => ({
      url: `${siteUrl}${page.path === '/' ? '' : page.path}`,
      lastModified: now,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
    })),
    ...blogEntries,
    ...changelogEntries,
  ];
}

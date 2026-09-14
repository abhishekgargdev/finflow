import { NextResponse } from 'next/server';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { getAllBlogPosts } from '@/content/publications';
import { getSiteUrl } from '@/lib/seo';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const siteUrl = getSiteUrl();
  const posts = getAllBlogPosts();

  const itemsXml = posts
    .map((post) => {
      const postUrl = `${siteUrl}${ROUTES.BLOG}/${post.slug}`;
      const pubDate = new Date(post.publishedAt).toUTCString();
      const categoriesXml = post.tags
        .map((tag) => `<category>${escapeXml(tag)}</category>`)
        .join('');
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(postUrl)}</link>
      <guid isPermaLink="true">${escapeXml(postUrl)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <description>${escapeXml(post.excerpt)}</description>
      ${categoriesXml}
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(APP_CONFIG.NAME)} Blog</title>
    <link>${escapeXml(`${siteUrl}${ROUTES.BLOG}`)}</link>
    <description>${escapeXml(APP_CONFIG.DESCRIPTION)}</description>
    <language>en</language>
    <atom:link href="${escapeXml(`${siteUrl}/blog/rss.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}

import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/features',
          '/how-it-works',
          '/pricing',
          '/about',
          '/security',
          '/contact',
          '/faq',
          '/blog',
          '/changelog',
          '/privacy',
          '/terms',
          '/cookies',
        ],
        disallow: [
          '/dashboard',
          '/accounts',
          '/advisor',
          '/budgets',
          '/categories',
          '/documents',
          '/expenses',
          '/groups',
          '/help',
          '/import-export',
          '/income',
          '/investments',
          '/loans',
          '/reports',
          '/settings',
          '/transactions',
          '/admin',
          '/login',
          '/signup',
          '/forgot-password',
          '/reset-password',
          '/verify-email',
          '/2fa-challenge',
          '/account-locked',
          '/session-expired',
          '/api/',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}

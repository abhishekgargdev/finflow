import type { Metadata } from 'next';
import { APP_CONFIG } from '@/constants/app';
import { API_ROUTES } from '@/constants/routes';
import { buildCloudinaryPublicUrl } from '@/lib/cloudinary-url';

/**
 * Resolves the canonical origin URL for metadata, sitemaps, and JSON-LD.
 */
export function getSiteUrl(): string {
  const raw =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
  try {
    return new URL(raw).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export interface PageMetadataInput {
  title: string;
  description: string;
  path: string;
  ogSubtitle?: string;
  ogSection?: string;
  coverPublicId?: string | null;
  ogPublicId?: string | null;
  type?: 'website' | 'article';
  publishedTime?: string;
  noIndex?: boolean;
}

/**
 * Builds consistent Next.js Metadata with canonical URL, dynamic OG image, and Twitter card.
 */
export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}${input.path === '/' ? '' : input.path}`;

  const customOgUrl = input.ogPublicId
    ? buildCloudinaryPublicUrl(input.ogPublicId, {
        width: 1200,
        height: 630,
        crop: 'fill',
        gravity: 'auto',
        format: 'auto',
        quality: 'auto',
      })
    : '';

  const coverUrl = input.coverPublicId
    ? buildCloudinaryPublicUrl(input.coverPublicId, {
        width: 640,
        height: 480,
        crop: 'fill',
        gravity: 'auto',
        format: 'jpg',
        quality: 'auto',
      })
    : '';

  const ogParams = new URLSearchParams({
    title: input.title,
    subtitle: input.ogSubtitle ?? input.description.slice(0, 120),
    ...(input.ogSection ? { section: input.ogSection } : {}),
    ...(coverUrl ? { cover: coverUrl } : {}),
  });
  const defaultStaticOgUrl = `${siteUrl}/og-image.jpg`;
  const ogImageUrl =
    customOgUrl ||
    (input.path === '/'
      ? defaultStaticOgUrl
      : `${siteUrl}${API_ROUTES.OG_IMAGE}?${ogParams.toString()}`);

  return {
    title: input.title,
    description: input.description,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: input.noIndex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: input.type ?? 'website',
      siteName: APP_CONFIG.NAME,
      title: `${input.title} | ${APP_CONFIG.NAME}`,
      description: input.description,
      url: canonicalUrl,
      ...(input.publishedTime ? { publishedTime: input.publishedTime } : {}),
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${input.title} — ${APP_CONFIG.NAME}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${input.title} | ${APP_CONFIG.NAME}`,
      description: input.description,
      images: [ogImageUrl],
    },
  };
}

/**
 * Safely serializes structured data into JSON-LD without allowing script tag breakout.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildWebSiteJsonLd(): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: APP_CONFIG.NAME,
    url: siteUrl,
    description: APP_CONFIG.DESCRIPTION,
    inLanguage: 'en',
  };
}

export function buildBreadcrumbJsonLd(
  items: readonly { name: string; path: string }[],
): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path === '/' ? '' : item.path}`,
    })),
  };
}

export function buildOrganizationJsonLd(): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: APP_CONFIG.NAME,
    url: siteUrl,
    logo: `${siteUrl}/pwa-512x512.png`,
    description: APP_CONFIG.DESCRIPTION,
    sameAs: [],
  };
}

export function buildWebApplicationJsonLd(): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: APP_CONFIG.NAME,
    url: siteUrl,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript and modern browser with Service Worker support',
    description: APP_CONFIG.DESCRIPTION,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
    },
  };
}

export function buildFaqJsonLd(
  items: readonly { question: string; answer: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

import type { Metadata, Viewport } from 'next';
import { Rubik } from 'next/font/google';
import type { ReactNode } from 'react';
import { RouteProgressBar } from '@/components/layout/route-progress-bar';
import { ServiceWorkerRegistrar } from '@/components/pwa/service-worker-registrar';
import { APP_CONFIG } from '@/constants/app';
import { getSiteUrl } from '@/lib/seo';
import { AppProviders } from '@/providers/app-providers';
import './globals.css';

const rubik = Rubik({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-rubik',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#070d1b' },
    { media: '(prefers-color-scheme: light)', color: '#f5f7fb' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const siteUrl = getSiteUrl();
const defaultOgImage = `${siteUrl}/og-image.jpg`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${APP_CONFIG.NAME} — Personal Finance Management PWA`,
    template: `%s | ${APP_CONFIG.NAME}`,
  },
  description: APP_CONFIG.DESCRIPTION,
  applicationName: APP_CONFIG.NAME,
  category: 'finance',
  referrer: 'origin-when-cross-origin',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  keywords: [
    'personal finance',
    'expense tracker',
    'income tracker',
    'budgeting app',
    'net worth tracker',
    'investment portfolio tracker',
    'XIRR calculator',
    'bill reminders',
    'loan tracker',
    'split group expenses',
    'Google Sheets finance sync',
    'AI financial insights',
    'offline finance PWA',
    'multi-currency finance app',
  ],
  authors: [{ name: APP_CONFIG.NAME }],
  creator: APP_CONFIG.NAME,
  publisher: APP_CONFIG.NAME,
  alternates: {
    canonical: siteUrl,
    types: {
      'application/rss+xml': `${siteUrl}/blog/rss.xml`,
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: APP_CONFIG.SHORT_NAME,
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/icon.svg'],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: APP_CONFIG.NAME,
    title: `${APP_CONFIG.NAME} — Personal Finance Management PWA`,
    description: APP_CONFIG.DESCRIPTION,
    url: siteUrl,
    images: [
      {
        url: defaultOgImage,
        width: 1200,
        height: 630,
        type: 'image/jpeg',
        alt: `${APP_CONFIG.NAME} — Personal finance, budgets, and investments dashboard`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${APP_CONFIG.NAME} — Personal Finance Management PWA`,
    description: APP_CONFIG.DESCRIPTION,
    images: [defaultOgImage],
  },
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION
      ? { google: process.env.GOOGLE_SITE_VERIFICATION }
      : {}),
    ...(process.env.BING_SITE_VERIFICATION
      ? { other: { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } }
      : {}),
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${rubik.variable} dark`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <AppProviders>
          <ServiceWorkerRegistrar />
          <RouteProgressBar />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}

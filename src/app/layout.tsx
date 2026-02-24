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

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${APP_CONFIG.NAME} — Personal Finance Management PWA`,
    template: `%s | ${APP_CONFIG.NAME}`,
  },
  description: APP_CONFIG.DESCRIPTION,
  applicationName: APP_CONFIG.NAME,
  keywords: [
    'personal finance',
    'expense tracker',
    'budgeting app',
    'investment portfolio tracker',
    'XIRR calculator',
    'Google Sheets finance sync',
    'AI financial insights',
    'finance PWA',
  ],
  authors: [{ name: APP_CONFIG.NAME }],
  creator: APP_CONFIG.NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: APP_CONFIG.SHORT_NAME,
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    siteName: APP_CONFIG.NAME,
    title: `${APP_CONFIG.NAME} — Personal Finance Management PWA`,
    description: APP_CONFIG.DESCRIPTION,
    url: siteUrl,
    images: [
      {
        url: '/api/og?title=FinFlow&subtitle=Clarity+for+every+account%2C+budget%2C+and+investment',
        width: 1200,
        height: 630,
        alt: `${APP_CONFIG.NAME} personal finance workspace`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${APP_CONFIG.NAME} — Personal Finance Management PWA`,
    description: APP_CONFIG.DESCRIPTION,
    images: ['/api/og?title=FinFlow&subtitle=Clarity+for+every+account%2C+budget%2C+and+investment'],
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

import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/constants/app';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: `${APP_CONFIG.NAME} — Personal Finance`,
    short_name: APP_CONFIG.SHORT_NAME,
    description: APP_CONFIG.DESCRIPTION,
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone'],
    orientation: 'portrait-primary',
    lang: 'en',
    dir: 'ltr',
    prefer_related_applications: false,
    background_color: '#070d1b',
    theme_color: '#070d1b',
    categories: ['finance', 'productivity'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Add Expense',
        short_name: 'Expense',
        description: 'Quickly record a new expense transaction',
        url: '/dashboard?action=add-expense',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Add Income',
        short_name: 'Income',
        description: 'Quickly record incoming cash flow',
        url: '/dashboard?action=add-income',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Scan Receipt',
        short_name: 'Receipt',
        description: 'Capture and parse a receipt into expenses',
        url: '/expenses?action=scan-receipt',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}

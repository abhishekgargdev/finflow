import type { AuthUserProfile, LoginHistoryEntry } from '@/modules/auth/schema';

export const SAMPLE_AUTH_USER: AuthUserProfile = {
  id: '6758c100a1b2c3d4e5f60001',
  name: 'Aarav Sharma',
  email: 'aarav@example.com',
  emailVerified: '2026-12-01T08:15:00.000Z',
  avatar: null,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  locale: 'en-IN',
  theme: 'dark',
  preferences: {
    compactAmounts: false,
    emailAlerts: true,
    weeklyDigest: false,
  },
  hasPassword: true,
  createdAt: '2026-11-18T06:00:00.000Z',
};

export const SAMPLE_LOGIN_HISTORY: readonly LoginHistoryEntry[] = [
  {
    id: 'lh-01',
    provider: 'credentials',
    status: 'success',
    ipAddress: '103.21.58.14',
    userAgent: 'Mozilla/5.0 Chrome/131.0',
    deviceLabel: 'Chrome on macOS',
    createdAt: '2026-12-10T18:20:00.000Z',
  },
  {
    id: 'lh-02',
    provider: 'google',
    status: 'success',
    ipAddress: '103.21.58.14',
    userAgent: 'Mozilla/5.0 Safari/605.1',
    deviceLabel: 'Safari on iOS',
    createdAt: '2026-12-09T11:05:00.000Z',
  },
  {
    id: 'lh-03',
    provider: 'credentials',
    status: 'failed',
    ipAddress: '49.36.112.90',
    userAgent: 'Mozilla/5.0 Firefox/133.0',
    deviceLabel: 'Firefox on Windows',
    createdAt: '2026-12-08T04:42:00.000Z',
  },
] as const;

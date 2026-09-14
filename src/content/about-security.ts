import type { MarketingIconName } from './landing';

export const ABOUT_CONTENT = {
  kicker: 'About FinFlow',
  title: 'Built for people who outgrew spreadsheets but refuse opaque finance apps.',
  intro:
    'Most personal finance tools either oversimplify your money into a single spending chart or lock your records behind ad-supported walls. FinFlow was engineered to combine accounting-grade ledger rigor with calm, modern speed.',
  principles: [
    {
      index: '01',
      title: 'Exact numbers, zero drift',
      description:
        'Floating-point errors belong nowhere near money. Every ledger amount is stored as integer minor units with currency metadata and updated inside atomic database transactions.',
    },
    {
      index: '02',
      title: 'Portable by design',
      description:
        'Your financial history belongs to you. Structured Excel imports, one-click archive exports, and continuous Google Sheets mirroring ensure you are never locked in.',
    },
    {
      index: '03',
      title: 'Privacy before monetization',
      description:
        'FinFlow strips PII before AI queries, never requires bank passwords, avoids invasive third-party ad trackers, and loads optional analytics only after explicit cookie consent.',
    },
    {
      index: '04',
      title: 'Fast on every screen and signal',
      description:
        'From a 360px phone on a subway to a 4K desktop monitor, FinFlow pairs responsive layouts, keyboard command palettes, and an offline IndexedDB queue.',
    },
  ],
  // TODO-VERIFY: Add founder bio, company location, and registered entity details before public launch.
  teamNote:
    'Built with strict layered TypeScript architecture, ACID MongoDB ledger transactions, encrypted third-party token storage, and privacy-first AI routing.',
} as const;

export const SECURITY_PAGE_CONTENT = {
  kicker: 'Security & Trust Architecture',
  title: 'Defense in depth for personal financial records.',
  intro:
    'FinFlow treats every rupee, document, and OAuth token as sensitive data. Below is how authentication, storage, AI privacy, and transport controls work across the stack.',
  controls: [
    {
      icon: 'shield-check' as MarketingIconName,
      category: 'Authentication & Sessions',
      title: 'Rotating HttpOnly JWT cookies + optional TOTP 2FA',
      items: [
        'Passwords hashed with bcrypt (12 rounds) and never returned in API projections.',
        'Short-lived HS256 access tokens paired with opaque refresh tokens rotated on use.',
        'Sliding-window login lockout after repeated failures and full session revocation from Settings.',
        'Optional RFC 6238 TOTP two-factor authentication with encrypted secret storage.',
      ],
    },
    {
      icon: 'lock' as MarketingIconName,
      category: 'Encryption & Secrets',
      title: 'AES-256-GCM at rest and server-only secrets',
      items: [
        'Google Sheets OAuth refresh tokens and 2FA secrets encrypted via AES-256-GCM before storage.',
        'All API keys (MongoDB, Upstash, Gemini, Grok, NVIDIA, SMTP, VAPID) live exclusively on the server.',
        'Structured logger automatically redacts passwords, tokens, Bearer headers, and DB credentials.',
      ],
    },
    {
      icon: 'database' as MarketingIconName,
      category: 'Data Isolation & Integrity',
      title: 'Session-scoped queries and ACID balance transactions',
      items: [
        'Every repository extends BaseRepository scoping reads and writes by server-verified userId.',
        'Balance-mutating operations run inside MongoDB multi-document transactions.',
        'Soft deletion (deletedAt) preserves recoverability and financial audit trails.',
        'Incoming JSON payloads are screened to block NoSQL operator ($) and prototype-pollution keys.',
      ],
    },
    {
      icon: 'key-round' as MarketingIconName,
      category: 'Network, Headers & AI Privacy',
      title: 'CSP, CSRF origin checks, rate limits, and PII scrubbing',
      items: [
        'Strict Content-Security-Policy, HSTS, X-Content-Type-Options, and Referrer-Policy headers.',
        'Same-origin CSRF verification on all cookie-authenticated state-changing endpoints.',
        'Upstash Redis sliding-window rate limits across auth, contact, newsletter, AI, and API routes.',
        'PII scrubber strips names, emails, phones, and account numbers prior to any external AI call.',
      ],
    },
  ],
  disclosureEmail: 'security@finflow.app', // TODO-VERIFY: confirm security disclosure inbox
} as const;

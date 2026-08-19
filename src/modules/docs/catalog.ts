export type DocCategory = 'Core Guides' | 'Module Reference';

export interface DocCatalogEntry {
  slug: string;
  title: string;
  description: string;
  category: DocCategory;
  relativePath: string;
}

export const DOCS_CATALOG: readonly DocCatalogEntry[] = [
  {
    slug: 'readme',
    title: 'Overview & Quick Start',
    description: 'Product overview, module matrix, environment setup, and Vercel deployment.',
    category: 'Core Guides',
    relativePath: 'README.md',
  },
  {
    slug: 'architecture',
    title: 'System Architecture',
    description: 'Layered request flow, ACID transactions, Redis caching, and storage design.',
    category: 'Core Guides',
    relativePath: 'docs/ARCHITECTURE.md',
  },
  {
    slug: 'api',
    title: 'API Reference',
    description: 'Every REST, SSE, and cron endpoint with envelopes and examples.',
    category: 'Core Guides',
    relativePath: 'docs/API.md',
  },
  {
    slug: 'database',
    title: 'Database & Indexes',
    description: 'MongoDB collections, minor-unit schemas, soft deletes, and compound indexes.',
    category: 'Core Guides',
    relativePath: 'docs/DATABASE.md',
  },
  {
    slug: 'ai',
    title: 'AI & Provider Routing',
    description: '6-key Gemini rotation, Grok & NVIDIA fallback, PII stripping, and prompts.',
    category: 'Core Guides',
    relativePath: 'docs/AI.md',
  },
  {
    slug: 'security',
    title: 'Security Architecture',
    description: 'JWT sessions, AES-256-GCM encryption, TOTP 2FA, CSRF, and upload safety.',
    category: 'Core Guides',
    relativePath: 'docs/SECURITY.md',
  },
  {
    slug: 'deployment',
    title: 'Deployment Runbook',
    description: 'MongoDB Atlas, Upstash, S3/Blob, Google OAuth, VAPID push, and Vercel Crons.',
    category: 'Core Guides',
    relativePath: 'docs/DEPLOYMENT.md',
  },
  {
    slug: 'test-checklist',
    title: 'Final QA & Test Checklist',
    description: 'Module-by-module verification, PWA offline queue, responsive, and Lighthouse checks.',
    category: 'Core Guides',
    relativePath: 'docs/TEST_CHECKLIST.md',
  },
  {
    slug: 'changelog',
    title: 'Changelog',
    description: 'Chronological release history across all FinFlow modules.',
    category: 'Core Guides',
    relativePath: 'docs/CHANGELOG.md',
  },
  {
    slug: 'documents',
    title: 'Document Vault',
    description: 'Uploading, magic-byte checks, signed URLs, previews, and expiry alerts.',
    category: 'Module Reference',
    relativePath: 'docs/documents.md',
  },
  {
    slug: 'dashboard',
    title: 'Dashboard',
    description: 'Aggregated KPIs, spending heatmap, net worth, and customizable widgets.',
    category: 'Module Reference',
    relativePath: 'docs/dashboard.md',
  },
  {
    slug: 'expenses',
    title: 'Expenses & Budgets',
    description: 'Smart-add parser, receipts, subscriptions, and monthly budget alerts.',
    category: 'Module Reference',
    relativePath: 'docs/expenses.md',
  },
  {
    slug: 'income',
    title: 'Income',
    description: 'Recurring income schedules, atomic balances, and monthly trends.',
    category: 'Module Reference',
    relativePath: 'docs/income.md',
  },
  {
    slug: 'accounts',
    title: 'Accounts & Transfers',
    description: 'Bank, credit card, wallet balances, transfers, and reconciliation.',
    category: 'Module Reference',
    relativePath: 'docs/accounts.md',
  },
  {
    slug: 'categories',
    title: 'Categories & Tags',
    description: '2-level category hierarchy, default seed list, merge, and tags.',
    category: 'Module Reference',
    relativePath: 'docs/categories.md',
  },
  {
    slug: 'groups',
    title: 'Group Expenses',
    description: 'Split algorithms, debt simplification, invites, and mirror to personal.',
    category: 'Module Reference',
    relativePath: 'docs/groups.md',
  },
  {
    slug: 'loans',
    title: 'Lending & Borrowing',
    description: 'Interest/EMI schedules, people ledger, reminders, and overdue cron.',
    category: 'Module Reference',
    relativePath: 'docs/loans.md',
  },
  {
    slug: 'investments',
    title: 'Investments',
    description: 'Multi-asset holdings, XIRR, market feeds, news, and AI explainer.',
    category: 'Module Reference',
    relativePath: 'docs/investments.md',
  },
  {
    slug: 'advisor',
    title: 'AI Advisor',
    description: 'Streaming advisor chat, weekly insights, goals, and What-If Simulator.',
    category: 'Module Reference',
    relativePath: 'docs/advisor.md',
  },
  {
    slug: 'import-export',
    title: 'Import, Export & Backup',
    description: 'Styled Excel templates, 6-step import wizard, Undo, and JSON restore.',
    category: 'Module Reference',
    relativePath: 'docs/import-export.md',
  },
  {
    slug: 'google-sheets',
    title: 'Google Sheets Sync',
    description: 'Least-privilege OAuth, 9-tab workbook layout, and daily auto-sync.',
    category: 'Module Reference',
    relativePath: 'docs/google-sheets.md',
  },
  {
    slug: 'settings',
    title: 'Settings & Security',
    description: 'Profile, currency, themes, Web Push notifications, and 2FA setup.',
    category: 'Module Reference',
    relativePath: 'docs/settings.md',
  },
] as const;

const SLUG_MAP = new Map<string, DocCatalogEntry>(
  DOCS_CATALOG.map((entry) => [entry.slug, entry]),
);

const PATH_TO_SLUG = new Map<string, string>(
  DOCS_CATALOG.map((entry) => [entry.relativePath.toLowerCase(), entry.slug]),
);

export function findDocEntryBySlug(slug: string | undefined): DocCatalogEntry {
  if (slug) {
    const match = SLUG_MAP.get(slug.trim().toLowerCase());
    if (match) return match;
  }
  return DOCS_CATALOG[0];
}

export function resolveDocSlugFromRelativeHref(href: string): string | null {
  const cleaned = href.replace(/^\.\//, '').replace(/^\//, '').split('#')[0].toLowerCase();
  if (PATH_TO_SLUG.has(cleaned)) {
    return PATH_TO_SLUG.get(cleaned) ?? null;
  }
  if (PATH_TO_SLUG.has(`docs/${cleaned}`)) {
    return PATH_TO_SLUG.get(`docs/${cleaned}`) ?? null;
  }
  return null;
}

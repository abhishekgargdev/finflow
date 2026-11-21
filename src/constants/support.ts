export const HELP_CATEGORIES = [
  'getting-started',
  'accounts',
  'imports',
  'ai',
  'investments',
  'security',
] as const;

export type HelpCategory = (typeof HELP_CATEGORIES)[number];

export interface HelpCategoryMeta {
  id: HelpCategory;
  label: string;
  description: string;
}

export const HELP_CATEGORY_META: Record<HelpCategory, HelpCategoryMeta> = {
  'getting-started': {
    id: 'getting-started',
    label: 'Getting started',
    description: 'Workspace setup, budgets, goals, offline capture, and keyboard navigation.',
  },
  accounts: {
    id: 'accounts',
    label: 'Accounts',
    description: 'Bank accounts, wallets, credit cards, transfers, and balance reconciliation.',
  },
  imports: {
    id: 'imports',
    label: 'Imports',
    description: 'Excel/CSV wizard imports, validation rules, rollbacks, and Google Sheets sync.',
  },
  ai: {
    id: 'ai',
    label: 'AI',
    description: 'AI Advisor chat, what-if simulations, privacy redaction, and disclaimers.',
  },
  investments: {
    id: 'investments',
    label: 'Investments',
    description: 'Holdings, XIRR calculation, live market quotes, SIP reminders, and alerts.',
  },
  security: {
    id: 'security',
    label: 'Security',
    description: 'Two-factor authentication, session controls, audit logs, and trash recovery.',
  },
};

export const FEEDBACK_TYPES = ['bug', 'idea', 'question'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_TYPE_META: Record<
  FeedbackType,
  { label: string; placeholder: string; badgeLabel: string }
> = {
  bug: {
    label: 'Report a bug',
    badgeLabel: 'Bug',
    placeholder: 'Describe what happened, what you expected, and any steps to reproduce it...',
  },
  idea: {
    label: 'Share an idea',
    badgeLabel: 'Idea',
    placeholder: 'Tell us about the workflow or capability that would make FinFlow better for you...',
  },
  question: {
    label: 'Ask a question',
    badgeLabel: 'Question',
    placeholder: 'What are you trying to accomplish? Include any context that helps us answer clearly...',
  },
};

export const FEEDBACK_STATUSES = ['new', 'reviewed', 'resolved'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const SUPPORT_LIMITS = {
  MAX_FEEDBACK_MESSAGE_LENGTH: 4000,
  MIN_FEEDBACK_MESSAGE_LENGTH: 10,
  MAX_SCREENSHOT_BYTES: 2 * 1024 * 1024, // 2 MB
  ALLOWED_SCREENSHOT_MIME_TYPES: ['image/png', 'image/jpeg', 'image/webp'] as const,
  MAX_SEARCH_QUERY_LENGTH: 120,
  MAX_WHATS_NEW_RELEASES: 5,
} as const;

export const SUPPORT_STORAGE_KEYS = {
  WHATS_NEW_SEEN_VERSION: 'finflow:whats-new-seen-version',
  LAST_SYNC_AT: 'finflow:last-sync-at',
} as const;

export const SUPPORT_EVENTS = {
  OPEN_FEEDBACK: 'finflow:open-feedback',
  OPEN_WHATS_NEW: 'finflow:open-whats-new',
  OPEN_SHORTCUTS: 'finflow:open-shortcuts',
} as const;

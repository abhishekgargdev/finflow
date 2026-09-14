export interface FaqEntry {
  id: string;
  category: 'General' | 'Security & Privacy' | 'AI & Investments' | 'Google Sheets & Data' | 'Mobile & Offline';
  question: string;
  answer: string;
}

export const FAQ_CATEGORIES = [
  'All',
  'General',
  'Security & Privacy',
  'AI & Investments',
  'Google Sheets & Data',
  'Mobile & Offline',
] as const;

export const FAQ_ITEMS: readonly FaqEntry[] = [
  {
    id: 'what-is-finflow',
    category: 'General',
    question: 'What makes FinFlow different from a basic expense tracker?',
    answer:
      'FinFlow unifies eleven personal finance workflows — accounts, expenses, income, budgets, group splits, personal loans, investments with XIRR, an encrypted document vault, Google Sheets sync, and a grounded AI advisor — on a single integer minor-unit ledger so balances never drift.',
  },
  {
    id: 'currencies',
    category: 'General',
    question: 'Which currencies and number formats does FinFlow support?',
    answer:
      'INR is configured by default with Indian lakh/crore grouping, and you can switch your workspace currency (USD, EUR, GBP, AED, SGD, CAD, AUD, JPY, and more), million/billion formatting, date format, timezone, and salary month start day anytime in Settings.',
  },
  {
    id: 'bank-credentials',
    category: 'Security & Privacy',
    question: 'Do I have to share my bank login password to use FinFlow?',
    answer:
      'No. FinFlow never asks for your net-banking credentials. You can add transactions manually, scan receipts, import bank Excel/CSV statements, or use the offline mobile quick-add drawer.',
  },
  {
    id: 'data-security',
    category: 'Security & Privacy',
    question: 'How is my financial data protected?',
    answer:
      'All database queries are scoped strictly by your server-verified session ID. Passwords use bcrypt hashing, sessions run on rotating HttpOnly cookies with optional TOTP two-factor authentication, third-party Google OAuth tokens are encrypted with AES-256-GCM, and every API route enforces Zod validation, CSRF checks, and Upstash rate limits.',
  },
  {
    id: 'ai-privacy',
    category: 'AI & Investments',
    question: 'Does the AI Financial Advisor see my name, email, or account numbers?',
    answer:
      'No. Before sending any context to AI providers (Gemini, Grok, or NVIDIA NIM), FinFlow aggregates your numeric totals server-side and strips personally identifiable information such as names, emails, phone numbers, and account numbers. You can also disable AI completely or clear your conversation history in Settings.',
  },
  {
    id: 'ai-hallucinations',
    category: 'AI & Investments',
    question: 'Can the AI Advisor invent balances or give financial advice?',
    answer:
      'No. All balances, budgets, and XIRR figures are calculated deterministically from your database and market data sources — AI only explains patterns and models scenarios you request. Every investment response includes the disclaimer: "Educational information, not financial advice."',
  },
  {
    id: 'xirr-calculation',
    category: 'AI & Investments',
    question: 'How does FinFlow calculate investment returns and XIRR?',
    answer:
      'FinFlow uses a pure-function Newton-Raphson XIRR calculation over your dated buy, SIP, dividend, and sell cash flows, combined with cached live quotes and mutual fund NAVs to show both realized and unrealized P&L.',
  },
  {
    id: 'google-sheets-access',
    category: 'Google Sheets & Data',
    question: 'What Google Drive access does Google Sheets sync request?',
    answer:
      'FinFlow requests least-privilege scopes (spreadsheets and drive.file only). It can only access the single "FinFlow Data" spreadsheet it creates for you — it cannot read, list, or edit your other Google Drive files. You can disconnect and revoke access anytime.',
  },
  {
    id: 'export-ownership',
    category: 'Google Sheets & Data',
    question: 'Can I export or permanently delete all my data?',
    answer:
      'Yes. You can export your full financial history to formatted Excel (.xlsx) or CSV archives at any time from Import & Export or Settings, and you can permanently wipe financial data or delete your account with password and email confirmation.',
  },
  {
    id: 'offline-pwa',
    category: 'Mobile & Offline',
    question: 'How does offline mode work on my phone?',
    answer:
      'Install FinFlow to your home screen as a Progressive Web App. When you lose network connectivity, FinFlow displays an offline banner and lets you record expenses and income directly into a local IndexedDB queue. Once you reconnect, Background Sync replays each entry cleanly without duplicates.',
  },
] as const;

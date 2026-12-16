# FinFlow — Final Pre-Launch & Module Test Checklist

Use this checklist to validate every module, PWA capability, responsive viewport, security control, and deployment prerequisite before promoting a release to production.

---

## 1. Authentication & Security

- [ ] **Sign up (`/signup`)**: Creates account, hashes password with bcrypt, seeds default categories + Cash account, sends email verification link.
- [ ] **Sign in (`/login`)**: Rejects invalid credentials with generic message; rate-limits brute-force attempts (`AUTH_STRICT`); sets `HttpOnly; Secure; SameSite=None` JWT + refresh cookies.
- [ ] **2FA (TOTP)**: Setup QR code in `/settings` -> Security tab, verify 6-digit code, verify login prompts for TOTP, disable 2FA cleanly.
- [ ] **CSRF protection**: Verify cross-origin `POST`/`PATCH`/`DELETE` without matching `Origin` or `X-Requested-With: FinFlow` returns `403 CSRF_REJECTED`.
- [ ] **NoSQL injection guard**: Sending `{ "$gt": "" }` or `{ "__proto__": {} }` in any JSON body returns `400 VALIDATION_ERROR`.
- [ ] **Security headers**: Confirm `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` on `/` and `/api/health`.
- [ ] **Logout purge**: Sign out clears React Query cache, Service Worker API cache (`CLEAR_API_CACHE`), and local offline dropdown snapshot.

## 2. Accounts, Categories & Core Ledger

- [ ] **Accounts (`/accounts`)**: Create Bank, Credit Card (with credit limit/billing/due day), Cash, and Investment accounts; verify opening balance in integer minor units; test atomic Transfer, Balance Adjustment, Reconciliation, and Drag-to-Reorder.
- [ ] **Categories & Tags (`/categories`)**: Create parent & subcategory, merge two categories (verify transactions reassign atomically), archive/delete with Undo toast.
- [ ] **Income (`/income`)**: Create one-time & recurring income; verify account balance increments inside MongoDB transaction; test search, filters, pagination, bulk actions, and soft-delete Undo.
- [ ] **Expenses & Budgets (`/expenses`, `/budgets`)**: Record expense with receipt attachment; verify balance decrements atomically; test Smart Natural-Language Parse (`"Swiggy 450 yesterday"`); verify budget 80% warning & 100% exceeded alerts.
- [ ] **Transactions (`/transactions`)**: Unified searchable feed across income, expenses, and transfers with filters.

## 3. Command Center Dashboard (`/`)

- [ ] **KPIs & Widgets**: Verify Net Worth, Monthly Income, Monthly Expense, Savings Rate, Cash Flow, Category Donut, Spending Heatmap, Budgets, Lending, Groups, Investments, and Financial Health Score render cleanly.
- [ ] **Customization**: Drag-to-reorder widgets, hide/restore widgets in Customize drawer, verify persistence across reload.
- [ ] **Dynamic Chart Loading**: Confirm chart widgets stream with skeletons and do not block initial paint.

## 4. Group Expenses, Lending & Investments

- [ ] **Groups (`/groups`)**: Create group, add equal/exact/percentage/shares split expense, verify Simplify Debts minimum transfers, record settlement, verify activity audit log.
- [ ] **Loans (`/loans`)**: Create Lent & Borrowed loans (none, simple, compound interest + EMI schedule), record partial payment synced to account, verify WhatsApp reminder link.
- [ ] **Investments (`/investments`)**: Add Stock, ETF, Mutual Fund, Crypto, or FD holding; record Buy/Sell/Dividend transactions; refresh live prices; check XIRR & P&L; verify educational disclaimer (`"Educational information, not financial advice."`).

## 5. AI Financial Advisor (`/advisor`)

- [ ] **Streaming Chat**: Ask a question about monthly spending; verify 3-section `WHAT / WHY / WHERE` streamed SSE answer with deep links and zero invented numbers.
- [ ] **Provider Fallback**: Confirm Gemini key rotation -> Grok -> NVIDIA NIM fallback works gracefully without exposing keys.
- [ ] **Goals & What-If Simulator**: Create goal, run SIP wealth and loan prepayment simulations.

## 6. Import/Export, Google Sheets, Documents & Settings

- [ ] **Import/Export (`/import-export`)**: Download styled `.xlsx` template with dropdown validations; run 6-step import wizard (upload, map columns, Zod preview + inline fix, duplicate detection, resolve unknowns, commit + error report); Undo import job; export `.xlsx`, `.csv`, and full JSON backup/restore.
- [ ] **Google Sheets (`/import-export` & `/settings`)**: Connect Google account (least-privilege `spreadsheets` + `drive.file` scopes), run initial sync creating `FinFlow Data` workbook with Summary formulas & chart, verify re-sync replaces tabs cleanly without duplicates, disconnect with confirm dialog.
- [ ] **Documents (`/documents`)**: Drag-and-drop PDF/PNG/JPG/XLSX/DOCX (<= 10 MB), verify magic-byte validation rejects spoofed files and blocks EICAR signature, preview PDF/images inline, replace file, download via signed URL, soft-delete with Undo.
- [ ] **Settings (`/settings`)**: Test all 9 tabs (Profile, Preferences, Appearance, Notifications + Web Push VAPID, Security, AI, Integrations, Data, Manage Lists).
- [ ] **Docs & Help (`/help`)**: Search docs sidebar, render README and `/docs/*` Markdown safely, copy code blocks, jump via right-hand TOC.

## 7. PWA, Offline Queue & Push Notifications

- [ ] **Manifest (`/manifest.webmanifest`)**: Valid `id`, `name`, `short_name` (<= 12 chars), `display: standalone`, `192x192` & `512x512` `any` + `maskable` icons, 3 shortcuts (`Add Expense`, `Add Income`, `Scan Receipt`).
- [ ] **Install Prompt**: Verify in-app Install button appears on Chromium desktop/Android and shows guided iOS Safari Add-to-Home-Screen modal on iOS; hides in standalone mode.
- [ ] **Offline Mode & IndexedDB Queue**: Toggle DevTools Network -> Offline; confirm offline banner appears; add an Expense and an Income via Quick Add (`Alt+E` / `Alt+I`); confirm pending count badge increments; toggle Online and verify automatic sync + toast + ledger update.
- [ ] **Service Worker Update**: Deploy updated `sw.js`, reload, verify **"FinFlow update ready — Reload to update"** toast appears and activates cleanly.
- [ ] **Web Push**: Subscribe in `/settings` -> Notifications, click Send Test Push, verify notification opens target URL on click.

## 8. Responsive Viewports, Accessibility & Lighthouse

- [ ] **360px (Mobile)**: No horizontal scroll; mobile bottom tab bar + floating `+` button visible; tables switch to cards; touch targets >= 44px.
- [ ] **768px (Tablet)**: Collapsible sidebar + 2-column dashboard grids; drawers fit cleanly.
- [ ] **1024px (Laptop)**: Sidebar + dense data tables + split preview drawers.
- [ ] **1440px (Desktop / 4K)**: Centered `max-w-[1440px]` workspace container; 12-column dashboard grid.
- [ ] **Keyboard & A11y**: Tab reveals `Skip to main content`; `Ctrl/Cmd+K` opens Command Palette with arrow/Enter/Esc navigation; `?` opens Keyboard Shortcuts modal; `prefers-reduced-motion` disables transitions cleanly.
- [ ] **Lighthouse**: Run Lighthouse against production build (`npm run build && npm run start`) — verify PWA installability passes and Performance >= 90, Accessibility >= 95, Best Practices >= 95.

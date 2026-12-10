# FinFlow Testing & Quality Guide

This guide covers FinFlow's automated test pyramid, E2E verification, security audits, bundle budgets, and CI enforcement.

## 1. Unit, Component & Repository Tests (`Vitest`)

Configured in `vitest.config.mts` + `vitest.setup.ts` (with `@vitejs/plugin-react`, `@testing-library/jest-dom`, `msw/node`, and `mongodb-memory-server` helpers):

- **Pure financial & module suites (`src/**/__tests__/*.test.ts`)**: Integer minor-unit money conversion (`toMinor`, `fromMinor`, `sumMinor`, `formatMoney`), group splits, loan interest & month-end recurrence clamping, XIRR, double-entry balance invariance, privacy ZIP/grace-period math, and all module calculation suites (`bills`, `reports`, `insights`, `networth`, `search`, `trash`, `activity`, `support`, `admin`, `groups`, `loans`, `investments`, `settings`, `onboarding`).
- **React Testing Library + MSW (`tests/unit/*.test.tsx`)**: Component rendering and accessibility assertions backed by reusable `mswServer` handlers (`tests/setup/msw-handlers.ts`).
- **MongoDB Memory Server (`tests/setup/mongo-memory.ts`)**: Isolated in-memory Mongoose connection (`connectTestMongo`, `clearTestMongo`, `disconnectTestMongo`) for repository and service integration tests without touching live Atlas clusters.

```bash
pnpm test           # Run all unit, component, and integration tests once
pnpm test:watch     # Interactive Vitest watch mode
pnpm test:coverage  # Emit V8 coverage report under coverage/
```

## 2. Integration Tests (`tests/integration/`)

- `tests/integration/api-flows.test.ts`: Validates signup/login Zod schemas, bcrypt password hashing & SHA-256 token non-reversibility, strict integer minor-unit enforcement on income/expense payloads, and untrusted spreadsheet cell formula sanitization.

## 3. End-to-End Tests (`Playwright`)

Configured in `playwright.config.ts` with three device projects (`desktop-chrome`, `mobile-chrome` Pixel 7, and `mobile-safari` iPhone 14):

- `tests/e2e/smoke.spec.ts`: Verifies `/api/health` & `/api/ready`, zero horizontal overflow on landing & login screens, and authenticated Login -> Dashboard -> Expenses -> Import/Export navigation (set `E2E_USER_EMAIL` & `E2E_USER_PASSWORD`).
- `tests/e2e/auth-pages.spec.ts`: Verifies single `AuthShell` rendering, input icon/label layout, and zero `TODO-VERIFY` text across all 8 auth views.
- `tests/e2e/loading-and-dialogs.spec.ts`: Throttles `/api/**` network responses to assert zero-CLS shimmer skeletons and tests `useConfirm()` / `TypedConfirmDialog` cancellation & phrase matching.

Run Playwright locally:

```bash
pnpm exec playwright install --with-deps chromium webkit
E2E_START_SERVER=1 pnpm test:e2e
```

## 4. Linting, Formatting, Security & Bundle Scripts

```bash
pnpm lint               # ESLint flat config + check-todo-verify rendered guard
pnpm format:check       # Prettier formatting + Tailwind CSS class sorting check
pnpm typecheck          # TypeScript compiler check
pnpm typecheck:strict   # Extra strict tsconfig.strict.json verification
pnpm audit:deps         # Static secret pattern scan + npm audit
pnpm check:images       # 150 KB WebP/AVIF & manifest integrity check
pnpm analyze            # Build with @next/bundle-analyzer HTML reports
pnpm report:bundle      # Inspect .next/app-build-manifest.json per-route JS budgets
pnpm docs:api           # Regenerate docs/API_GENERATED.md from route handlers & Zod schemas
```

## 5. GitHub Actions CI (`.github/workflows/`)

- **`ci.yml` (every PR & push to `main`)**: Installs via `pnpm`, runs `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm audit:deps`, `pnpm check:images`, `pnpm build`, and `pnpm report:bundle`.
- **`playwright.yml` (pushes to `main`)**: Builds the production bundle, runs Playwright smoke tests on `desktop-chrome` and `mobile-chrome`, and uploads the HTML report artifact.

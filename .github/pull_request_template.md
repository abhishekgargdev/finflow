## Summary

<!-- Describe what module or fix this PR implements and link any issue. -->

## Type of Change

- [ ] Feature (`feat(<scope>): ...`)
- [ ] Bug fix (`fix(<scope>): ...`)
- [ ] Tooling / CI / Refactor (`chore|ci|refactor(<scope>): ...`)
- [ ] Documentation (`docs(<scope>): ...`)

## Module Review Pass Checklist

### 1. Architecture & Code Hygiene
- [ ] Route handlers (`src/app/api/*`) use `withApi()`, validate with Zod, call services only, and return `{ success, data, error, meta }`.
- [ ] Business logic, caching, and transactions stay inside `src/modules/<module>/service.ts`.
- [ ] Database queries stay inside `src/modules/<module>/repository.ts` extending `BaseRepository` with `userId` scoping, pagination, and soft delete (`deletedAt`).
- [ ] Types are inferred from Zod (`schema.ts`), constants live in `src/constants/`, and env vars are accessed exclusively via `src/config/env.ts`.
- [ ] Strict TypeScript (`no any`), no `console.log` (use `logger`), and zero `TODO-VERIFY` strings in JSX or `src/content/*`.

### 2. Financial Integrity & Security
- [ ] Monetary values are stored as integer minor units (paise/cents) + currency code — zero floats.
- [ ] Balance-changing operations execute inside MongoDB transactions and cron triggers are idempotent.
- [ ] Proper compound indexes added for new queries; list endpoints enforce pagination/filtering/sorting.
- [ ] Secrets remain server-side only; third-party tokens encrypted at rest; AI prompts strip PII and include educational disclaimers.

### 3. UI, Loading States & Accessibility
- [ ] Reuses primitives (`src/components/ui`) and composites (`src/components/common`) — no duplicate loaders, skeletons, or confirm dialogs.
- [ ] All 4 view states handled: loading (matching skeleton), empty (`EmptyState`), error (`ErrorState` with retry), success.
- [ ] Async buttons show spinner & disabled state; destructive actions use `ConfirmDialog`/`TypedConfirmDialog` and Undo toast for deletes.
- [ ] Responsive 320px–4K (no horizontal scroll, 44px touch targets), `prefers-reduced-motion` respected, AA contrast & keyboard navigation verified.

### 4. Testing & Documentation
- [ ] Unit tests (`Vitest`), MongoDB Memory Server repository/service tests, and Playwright smoke tests updated where applicable.
- [ ] Updated `README.md`, relevant `/docs` file(s), `.env.example`, and `CHANGELOG.md` (and ran `pnpm docs:api` if API routes changed).

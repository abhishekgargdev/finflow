# Contributing to FinFlow

Thank you for contributing to FinFlow. Every module follows the same architecture, code quality gates, testing setup, and documentation workflow.

---

## 1. Prerequisites & Local Setup

- **Node.js**: Use Node **22 LTS** (pinned in `.nvmrc`; run `nvm use` or `fnm use`).
- **Package Manager**: **pnpm** (`packageManager: "pnpm@10.4.1"`). Enable Corepack once (`corepack enable`) so `pnpm` matches the repository version automatically.
- **Editor**: Any editor supporting `.editorconfig` (UTF-8, LF line endings, 2-space indentation, final newline).

```bash
nvm use
corepack enable
pnpm install
cp .env.example .env.local
pnpm dev
```

---

## 2. Script Reference

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `pnpm dev` | Starts Next.js App Router dev server on port 3000. |
| `build` | `pnpm build` | Builds the production Next.js bundle. |
| `start` | `pnpm start` | Serves the production build (`next start`). |
| `lint` | `pnpm lint` | Runs ESLint flat config + `check-todo-verify` rendered marker guard. |
| `lint:todo-verify` | `pnpm lint:todo-verify` | Fails if `TODO-VERIFY` appears inside JSX or `src/content/*`. |
| `typecheck` | `pnpm typecheck` | Runs `tsc --noEmit` across the codebase. |
| `typecheck:strict` | `pnpm typecheck:strict` | Runs `tsc -p tsconfig.strict.json --noEmit` with `noUncheckedIndexedAccess` & `exactOptionalPropertyTypes`. |
| `test` | `pnpm test` | Runs Vitest unit, component (RTL + MSW), and repository (`mongodb-memory-server`) tests. |
| `test:watch` | `pnpm test:watch` | Runs Vitest in interactive watch mode. |
| `test:coverage` | `pnpm test:coverage` | Generates V8 coverage reports in `coverage/`. |
| `test:e2e` | `pnpm test:e2e` | Runs Playwright E2E tests across Desktop Chrome and Mobile Pixel 7 / iPhone 14. |
| `format` | `pnpm format` | Formats all files with Prettier + Tailwind CSS class sorting. |
| `format:check` | `pnpm format:check` | Checks formatting without modifying files (used in CI). |
| `analyze` | `pnpm analyze` | Builds with `ANALYZE=true` to generate `@next/bundle-analyzer` reports. |
| `seed` | `pnpm seed` | Seeds realistic demo data (`scripts/seed.ts`). |
| `jobs:sync` | `pnpm jobs:sync` | Syncs cron schedules from `vercel.json` to Upstash QStash (`--dry-run`, `--prune`). |
| `docs:api` | `pnpm docs:api` | Generates `docs/API_GENERATED.md` from `src/app/api/*` and `src/modules/*/schema.ts`. |
| `audit:deps` | `pnpm audit:deps` | Scans `src/` for secret patterns and audits production dependencies. |
| `check:images` | `pnpm check:images` | Verifies every image under `public/images/` is `< 150 KB` WebP/AVIF. |
| `report:bundle` | `pnpm report:bundle` | Audits `.next/app-build-manifest.json` per-route bundle budgets. |

---

## 3. Git Hooks & Conventional Commits

Husky installs `.husky/pre-commit` and `.husky/commit-msg` automatically via `pnpm install` (`prepare`):

- **Pre-commit**: Runs `lint-staged` (ESLint `--fix` + Prettier on `.ts`/`.tsx`/`.js`/`.mjs`, Prettier on `.json`/`.md`/`.css`/`.yml`) and `node scripts/check-todo-verify.mjs`.
- **Commit-msg**: Validates commit messages with `commitlint` (`@commitlint/config-conventional` + FinFlow module scopes).

Format:
```text
<type>(<scope>): <imperative lowercase summary>

feat(expenses): add split-receipt line-item editor
fix(auth): prevent nested shell collapse on mobile reset screen
chore(tooling): configure vitest, msw, and github ci workflows
```

---

## 4. Coding, Testing & Documentation Standards

1. **Layered Architecture**: Keep route handlers thin (`withApi()` + Zod -> Service), business logic & transactions inside `src/modules/<module>/service.ts`, and Mongoose queries inside `repository.ts` extending `BaseRepository`.
2. **Financial Precision**: Store monetary values as integer minor units (`paise`/`cents`) + ISO currency code; never perform floating-point currency math.
3. **No `TODO-VERIFY` in UI**: Internal review markers may appear only in source comments (`// TODO-VERIFY: ...`), never inside JSX text, JSX attributes, or `src/content/*` copy.
4. **Testing**:
   - Pure logic & React components: Vitest + React Testing Library (`@testing-library/react`).
   - API mocking in tests: MSW (`tests/setup/msw-server.ts`).
   - Repository / Service DB tests: `mongodb-memory-server` (`tests/setup/mongo-memory.ts`).
   - Browser smoke tests: Playwright (`tests/e2e/*.spec.ts`).
5. **Docs Sync**: Update `README.md`, relevant `/docs/*.md`, `.env.example`, and `CHANGELOG.md` whenever modules, endpoints, models, cron schedules, or env vars change. Run `pnpm docs:api` after modifying API routes or Zod schemas.

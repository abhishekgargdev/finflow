# FinFlow Image & Illustration System

FinFlow uses an original, theme-aware visual system combining lightweight inline vector illustrations (`src/components/illustrations`) and budget-checked local WebP assets (`public/images/*.webp`) rendered exclusively through `AppImage` (`src/components/ui/app-image.tsx`).

## Design & Compliance Rules

- **100% Original Artwork**: Every SVG and WebP illustration is generated from FinFlow vector geometry. No stock photos of real people, no third-party bank or ticker brand logos, and no external hotlinked image URLs.
- **Theme Parity**: All SVGs reference FinFlow CSS custom properties (`--ff-accent`, `--ff-info`, `--ff-gain`, `--ff-loss`, `--ff-warning`, surface/line tokens). Raster showcase slots pair dedicated `-dark.webp` and `-light.webp` variants switched via Tailwind `dark:hidden` / `hidden dark:block` without hydration flicker.
- **Accessibility**: `AppImage` enforces `alt: string` at the TypeScript level. Decorative visuals must pass `decorative={true}` (emitting `alt=""` and `aria-hidden="true"`).
- **Performance & CLS Prevention**:
  - `AppImage` renders inside a fixed `aspectRatio` container with an inline base64 `blurDataURL`.
  - Below-the-fold images lazy-load by default; `priority` is reserved strictly for the landing hero (`heroDashboard`).
  - Maximum asset size budget is **150 KB** per image, audited via `npm run check:images` (`scripts/check-image-budgets.mjs`).
  - `public/images/*` assets carry `Cache-Control: public, max-age=31536000, immutable` headers in `next.config.ts`.
- **Automatic Fallback**: If any WebP image fails to load (`onError`), `AppImage` renders the slot's mapped SVG `<Illustration name={fallbackIllustration} />` automatically.

---

## Manifest Inventory (`src/constants/images.ts`)

| Key | Files (`public/images/...`) | Size on Disk | Dimensions | Aspect Ratio | Alt Text | Fallback SVG | Used In |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `heroDashboard` | `hero-dashboard-dark.webp`<br>`hero-dashboard-light.webp` | 11,024 B (10.8 KB)<br>11,586 B (11.3 KB) | 1200 × 675 | `16 / 9` | FinFlow consolidated net worth, cash flow sparkline, and portfolio allocation preview | `heroDashboard` | `/`, `/features` |
| `aiAdvisor` | `ai-advisor-dark.webp`<br>`ai-advisor-light.webp` | 12,468 B (12.2 KB)<br>12,954 B (12.7 KB) | 1200 × 675 | `16 / 9` | FinFlow grounded AI financial analysis orb with PII-redacted response cards | `aiOrb` | `/`, `/features` |
| `investmentsXirr` | `investments-xirr-dark.webp`<br>`investments-xirr-light.webp` | 9,328 B (9.1 KB)<br>9,806 B (9.6 KB) | 1200 × 675 | `16 / 9` | FinFlow portfolio XIRR trajectory and asset allocation chart | `investmentGrowth` | `/`, `/features` |
| `securityVault` | `security-vault-dark.webp`<br>`security-vault-light.webp` | 12,726 B (12.4 KB)<br>13,568 B (13.3 KB) | 1200 × 675 | `16 / 9` | FinFlow layered cryptographic vault with HttpOnly sessions and AES-256-GCM encryption | `securityShield` | `/`, `/security` |
| `mobilePwa` | `mobile-pwa-dark.webp`<br>`mobile-pwa-light.webp` | 5,972 B (5.8 KB)<br>6,156 B (6.0 KB) | 960 × 720 | `4 / 3` | FinFlow installed as a standalone Progressive Web App on mobile with offline queue | `mobilePwaPhone` | `/`, `/how-it-works` |
| `blogLedgerCover` | `blog-ledger-architecture.webp` | 2,650 B (2.6 KB) | 960 × 540 | `16 / 9` | Integer minor-unit ledger architecture diagram showing zero floating-point drift | `wallet` | `/blog`, `/blog/integer-minor-unit-ledgers` |
| `blogXirrCover` | `blog-xirr-math.webp` | 2,138 B (2.1 KB) | 960 × 540 | `16 / 9` | Portfolio XIRR cash-flow growth curve illustration | `investmentGrowth` | `/blog`, `/blog/understanding-portfolio-xirr` |
| `blogOfflinePwaCover` | `blog-offline-pwa.webp` | 2,232 B (2.2 KB) | 960 × 540 | `16 / 9` | Offline-first mobile PWA queue and background sync illustration | `mobilePwaPhone` | `/blog`, `/blog/offline-first-finance-pwa` |

---

## Vector Illustration Library (`src/components/illustrations`)

- **38 Themeable SVG Components** registered in `ILLUSTRATION_COMPONENTS` & `ILLUSTRATION_METADATA`, wrapped via `<IllustrationFrame size="sm | md | lg" tone="accent | gain | loss | warning | info" />`:
  - **Finance Core**: `heroDashboard`, `wallet`, `bank`, `cash`, `income`, `expense`, `category`
  - **Wealth & Collab**: `groupSplit`, `lendingHandshake`, `investmentGrowth`, `goalTarget`, `assetVault`, `aiOrb`
  - **Workspace & Analytics**: `reports`, `insightsChart`, `documents`, `notifications`, `calendarBills`, `trashBin`, `activityLog`, `helpGuide`, `settingsGear`
  - **Auth & Security**: `securityShield`, `mobilePwaPhone`, `emailEnvelope`, `envelopeCheck`, `keyLock`, `rocketGrowth`, `shieldPhone`, `locked`, `clockExpired`
  - **System States**: `successCheck`, `emptyBox`, `searchNotFound`, `offline`, `serverError`, `maintenance`, `forbidden`
- **Domain Geometric Glyphs** (`src/components/illustrations/domain-icons.tsx`):
  - `AccountBankGlyph`: geometric account icons (`bank`, `cash`, `wallet`, `credit_card`) used in `AccountCard`
  - `InvestmentAssetGlyph`: geometric asset class glyphs (`stock`, `mutual_fund`, `etf`, `crypto`, `gold`, `bond`, `fd`) used in Investments portfolio & holding detail views
  - `AiOrbBadgeGlyph`: floating AI launcher emblem used in `FloatingAiOrb`
- **Avatar Initials Fallback** (`src/components/ui/avatar.tsx`): renders verified `next/image` avatars with `referrerPolicy="no-referrer"` and falls back automatically to crisp typographic initials (`onError` or absent `src`).
- **Open Graph Social Cards** (`src/app/api/og/route.tsx`): edge-rendered 1200×630 PNG OG cards using FinFlow geometric SVG branding and navy gradient surfaces.

---

## Dev Verification

- **Gallery Route**: Visit `/dev/illustrations` in development (`NODE_ENV !== 'production'`) to preview all 38 SVG illustrations across frame sizes/tones, domain glyphs, and all 8 `AppImage` manifest slots in both dark and light themes.
- **Image Budget Audit**: Run `npm run check:images` to enforce the `150 KB` WebP/AVIF limit across `public/images/` and `src/assets/` and verify every manifest `src`, `darkSrc`, and `lightSrc` resolves to an existing file on disk.

# AI Advisor Module & Provider-Agnostic AI Service

## 1. Provider-Agnostic AI Service (`src/lib/ai/`)

All AI calls across FinFlow (Expenses Smart Add, Dashboard Advisor, Investments Portfolio Analysis, Streaming Chat Advisor, Weekly Insights, Goal Plans, and What-If Explanations) route through a single provider-agnostic orchestrator (`aiService`).

### Architecture
- `src/lib/ai/types.ts` — `AIProvider` interface (`generate()`, `stream()`, `generateJSON()`) and shared request/response types.
- `src/lib/ai/providers/gemini.ts` — `GeminiProvider` using `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.LOW`). Supports up to 6 rotating keys from `GEMINI_API_KEYS` with round-robin cursor state in Upstash Redis (`finflow:ai:gemini:cursor`). On HTTP `429` or quota errors, marks that key index cooling down in Redis (`finflow:ai:gemini:cooldown:<index>`, 120s TTL) and rotates to the next healthy key.
- `src/lib/ai/providers/openai-compat.ts` — `GrokProvider` (`xAI`, `grok-2-latest`) and `NvidiaProvider` (`NIM`, `meta/llama-3.1-70b-instruct`), supporting text generation, SSE token streaming, and JSON outputs.
- `src/lib/ai/pii.ts` — `stripPiiForAi()` and `sanitizeJsonForAi()` redact emails, UPI handles, PAN/tax IDs, phone/account/card numbers (10+ digits), and bearer/JWT tokens before any prompt leaves the server.
- `src/lib/ai/service.ts` — `AiService` enforces:
  1. User AI opt-out preference (`User.preferences.aiEnabled`)
  2. Per-user Upstash rate limiting (`AI_STRICT`)
  3. Per-user monthly usage counter in Redis (`finflow:ai:usage:<userId>:<YYYY-MM>`)
  4. SHA-256 context-hash response caching (`finflow:ai:cache:<hash>`, 300s TTL)
  5. Zod structured-output validation with **1 automatic corrective retry** on invalid JSON or schema mismatch
  6. Automatic fallback chain: **Gemini (6 rotating keys) -> Grok -> NVIDIA**
  7. Safe observability logs (provider, model, durationMs — never secrets or PII)

## 2. Advisor Domain Layer (`src/modules/advisor/`)

- `prompts.ts` — All system & user prompt templates kept in one dedicated file. Enforces zero invented numbers, no guaranteed investment returns, and the mandatory disclaimer `"Educational information, not financial advice."`
- `calculations.ts` — Pure integer-minor-unit math for:
  - `calculateGoalMetrics()` (remaining amount, progress %, months remaining, required monthly savings, on-track flag)
  - `runWhatIfSimulation()` (SIP compounding with step-up, lump-sum growth, loan prepayment savings, savings boost, 6-month emergency runway)
  - `detectDeterministicInsights()` across all 7 signals: `overspending`, `subscription_creep`, `unused_cash`, `high_interest_debt`, `emergency_fund_gap`, `savings_rate`, `investment_concentration`
  - `parseThreeSectionAnswer()` & `sanitizeInternalHref()` (extracts **WHAT / WHY / WHERE** and restricts deep links strictly to allowed FinFlow app paths)
- `context-builder.ts` — Builds a compact, PII-stripped financial summary across Accounts, Dashboard cash flow & health score, Recurring Subscriptions, Loans, Investments, Groups, and Active Goals.
- `model.ts` & `repository.ts` — Mongoose models (`Conversation`, `Message`, `Insight`, `Goal`) extending `BaseRepository` with `userId` scoping, soft deletes, and compound indexes.

## 3. Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/ai/chat` | SSE streaming context-aware chat with persistent conversation history and WHAT/WHY/WHERE parsing |
| `GET` | `/api/ai/conversations` | Paginated conversation history list |
| `GET`, `DELETE` | `/api/ai/conversations/[id]` | Load conversation messages or soft-delete thread |
| `GET` | `/api/ai/insights` | List user's persisted proactive insights |
| `POST` | `/api/ai/insights/generate` | Run on-demand 7-signal detector + optional AI refinement |
| `PATCH` | `/api/ai/insights/[id]` | Dismiss or restore an insight |
| `GET`, `POST` | `/api/goals` | List or create financial goals |
| `GET`, `PATCH`, `DELETE` | `/api/goals/[id]` | Inspect, update, or soft-delete a goal |
| `POST` | `/api/goals/[id]/plan` | Generate AI monthly savings roadmap for a goal |
| `POST` | `/api/ai/simulate` | Run deterministic What-If simulation + optional AI explanation |
| `GET`, `PATCH` | `/api/ai/settings` | Read monthly AI usage counter & toggle `preferences.aiEnabled` |
| `GET`, `POST` | `/api/cron/ai-weekly-insights` | Weekly `CRON_SECRET`-protected job generating idempotent insights + monthly Nodemailer health summary |

## 4. UI Components

- **Floating Animated AI Orb (`FloatingAiOrb`)** mounted inside `AppShell` across all authenticated pages, opening a page-aware SSE streaming slide-over drawer.
- **Dashboard AI Insight Widget** enhanced to surface persisted `Insight` documents with deep-link buttons.
- **Full-Page `/advisor` Workspace** featuring 4 tabs: **Advisor Chat**, **Weekly Insights**, **Goals & Plans**, and **What-If Simulator**, plus collapsible AI Privacy & Usage controls.
- **Settings (`/settings`)** includes `AdvisorSettingsCard` to opt out of AI or inspect monthly usage.

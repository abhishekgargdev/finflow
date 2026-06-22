# FinFlow AI Architecture & Provider Guide

FinFlow routes all AI capabilities through a single, provider-agnostic service under `src/lib/ai/`. No route handler or UI component calls a model SDK directly.

---

## 1. Multi-Provider Fallback & 6-Key Gemini Rotation

```mermaid
flowchart LR
  Req["Advisor / Parser / Move Explainer"] --> PII["stripPiiForAi()<br/>Redacts emails, phones, PAN, account #s"]
  PII --> Cache{"Redis SHA-256 Cache<br/>(5m TTL)"}
  Cache -- Hit --> Out["Verified Response + Disclaimer"]
  Cache -- Miss --> G["GeminiProvider<br/>Round-robin 1..6 keys<br/>Redis cursor + 120s cooldown on 429"]
  G -- Success --> Out
  G -- All keys exhausted --> Grok["GrokProvider (xAI)"]
  Grok -- Success --> Out
  Grok -- Failed --> NV["NvidiaProvider (NIM)"]
  NV --> Out
```

### Provider Interface (`src/lib/ai/types.ts`)
Every provider implements three uniform methods:
- `generate(request)`: Plain text completion with system instruction and temperature.
- `stream(request)`: Async iterable token stream used by `POST /api/ai/chat` (SSE).
- `generateJSON(request, schema)`: Structured JSON output parsed with Zod and 1 automatic corrective retry on malformed JSON.

### Key Rotation Mechanics (`src/lib/ai/providers/gemini.ts`)
- Reads up to 6 comma-separated keys from `GEMINI_API_KEYS` (falling back to single `GEMINI_API_KEY`).
- Maintains a shared round-robin cursor in Upstash Redis (`finflow:ai:gemini:cursor`).
- When a key receives HTTP `429` or quota exhaustion, it is placed into a 120-second Redis cooldown (`finflow:ai:gemini:cooldown:<index>`) and the router immediately fails over to the next healthy key without surfacing an error to the user.
- Users can override preferred provider order (`Auto`, `Gemini`, `Grok`, `NVIDIA`) or disable AI entirely in **Settings → AI**.

---

## 2. Grounding & Anti-Hallucination Rules

1. **Zero Invented Numbers**: Every financial number (balances, monthly income/expenses, category totals, loan balances, holding XIRR, P&L, savings rate) is computed deterministically in MongoDB or pure TypeScript (`src/modules/advisor/context-builder.ts`, `src/modules/advisor/calculations.ts`) before calling any LLM.
2. **Explain & Advise Only**: Prompts explicitly instruct models to cite only the structured context JSON provided in the prompt and never fabricate prices, returns, or account figures.
3. **Mandatory Investment Disclaimer**: All advisor responses, goal plans, and investment move explanations include:
   > *Educational information, not financial advice.*

---

## 3. Privacy & PII Scrubbing (`src/lib/ai/pii.ts`)

Before any text or JSON leaves FinFlow's servers:
- `stripPiiForAi()` redacts email addresses, phone numbers, 10+ digit account/card numbers, PAN/Aadhaar-like identifiers, and exact street addresses.
- `sanitizeJsonForAi()` recursively scrubs nested context objects while preserving safe numeric aggregates and category names.
- User opt-out (`User.preferences.aiEnabled === false` or `UserSettings.ai.enabled === false`) short-circuits AI endpoints cleanly before any provider call is made.

---

## 4. Prompt Templates & Use Cases

| Feature | Endpoint | Prompt Source | Output Format |
| --- | --- | --- | --- |
| **Advisor Chat** | `POST /api/ai/chat` | `src/modules/advisor/prompts.ts` | Server-Sent Events (`token`, `meta`, `done`) |
| **Weekly Insights** | `POST /api/ai/insights/generate` & Cron | `src/modules/advisor/prompts.ts` | Structured WHAT / WHY / WHERE cards with safe internal deep links |
| **Goal Planner** | `POST /api/goals/[id]/plan` | `src/modules/advisor/prompts.ts` | Deterministic monthly gap + structured action steps |
| **What-If Simulator** | `POST /api/ai/simulate` | `src/modules/advisor/calculations.ts` + `prompts.ts` | Deterministic 5-scenario projection + plain-English commentary |
| **Smart Expense Parser** | `POST /api/expenses/parse` | `src/modules/expenses/service.ts` | Zod-validated JSON (`amountMinor`, `merchant`, `categoryName`, `date`, `paymentMethod`) |
| **Investment Move Explainer** | `POST /api/investments/[id]/analyze` | `src/modules/investments/ai-analyzer.ts` | Grounded summary citing real quote delta + cached news headlines |

---

## 5. Quotas, Caching & Rate Limiting

- **Rate Limit**: All AI routes enforce `RATE_LIMIT_CONFIG.AI_STRICT` (10 requests / 60 seconds per user) via Upstash Ratelimit.
- **Monthly Usage Metering**: Increments `finflow:ai:usage:<userId>:<YYYY-MM>` in Redis (40-day TTL).
- **Response Caching**: Identical deterministic prompt/context hashes are cached for 5 minutes (`finflow:ai:cache:<sha256>`).

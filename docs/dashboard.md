# Dashboard Command Center Module (`src/modules/dashboard`)

## Overview

The FinFlow Dashboard is a responsive, animated 15-section personal finance command center powered by **one aggregated endpoint** (`GET /api/dashboard`) using MongoDB aggregation pipelines and a 60-second Upstash Redis cache with O(1) versioned invalidation on any financial write.

## API Endpoints

| Method | Path | Rate Limit | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard?range=this_month\|last_month\|3m\|6m\|ytd\|custom&from=&to=` | `API_NORMAL` | Returns the complete 15-section command center payload computed via MongoDB aggregations and cached in Upstash Redis (`60s` TTL). |
| `PATCH` | `/api/dashboard/preferences` | `API_NORMAL` | Persists the user's widget `order` and `hidden` widget IDs in `User.preferences.dashboardLayout` and invalidates cached dashboard snapshots. |
| `POST` | `/api/dashboard/advisor` | `AI_STRICT` | Answers contextual personal finance questions using strictly aggregated metrics with PII stripped (`stripPiiForAi()`) and appends `'Educational information, not financial advice.'`. |

## MongoDB Aggregation Pipelines (`repository.ts`)

All queries are strictly scoped by `{ userId: ObjectId(session.userId), deletedAt: null }`:

- **Income & Expense `$facet` pipelines**: Compute current period total, previous period total, monthly buckets (`$dateToString` `%Y-%m`), daily buckets (`%Y-%m-%d`), 6-month trend buckets, category spend breakdown (`$group` by `categoryId`), 91-day heatmap daily totals, Monday–Sunday `$dayOfWeek` weekday spend patterns, and current-month category spend for budgets.
- **Accounts, Budgets & Transfers**: Load active accounts (with credit utilization and upcoming credit card due dates), monthly budgets, recurring expenses due in the next 30 days, and recent transactions merged across income, expenses, and transfers (top 10).
- **Safe Cross-Module Snapshots**: Safely aggregates `investments`, `loans`/`lendings`, and `group_expenses` collections when populated, returning honest empty states without inventing figures when no records exist.

## 60-Second Upstash Redis Versioned Caching

- Cache key pattern: `finflow:dashboard:overview:<userId>:v<version>:<range>:<from>:<to>` (`TTL = 60s`).
- Version key: `finflow:dashboard:ver:<userId>`.
- Whenever any write service calls `cacheDelete(CACHE_KEYS.DASHBOARD_SUMMARY(userId))` (accounts, categories, income, expenses, budgets, transfers, or layout preferences), `src/lib/redis.ts` atomically increments `finflow:dashboard:ver:<userId>`, invalidating every cached date range in O(1) without Redis `SCAN`.

## 15 Command Center Sections

1. **Greeting Header & Date-Range Switcher**: Time-of-day greeting, `this_month`, `last_month`, `3m`, `6m`, `ytd`, and `custom` date range controls, Ask AI, Customize, and Refresh actions.
2. **KPI Strip**: 6 animated `StatCard` counters with period-over-period delta indicators (Net Worth, Total Balance, Income, Expenses with inverted gain/loss semantics, Net Savings, Savings Rate %).
3. **Income vs Expense**: Recharts Area/Bar toggle + Monthly/Daily toggle.
4. **Expense by Category**: Donut chart with center total and top category share legend.
5. **Cash Flow & Net Savings**: Waterfall breakdown (`Income -> Top 4 Categories -> Other -> Net Savings`) + Net Savings Line toggle.
6. **Spending Heatmap & Weekday Pattern**: 13-week GitHub-style daily intensity grid with hover tooltip + Monday–Sunday bar chart with peak weekday indicator.
7. **Budget Progress Rings**: SVG progress rings per monthly budget with over-budget and threshold warning banners.
8. **Accounts Overview & Net Worth Trend**: Horizontal snap account carousel with masked `last4` + 6-month net worth area chart.
9. **Investments Snapshot**: Invested, current value, total P&L %, top gainer/loser, and asset allocation donut.
10. **Lending & Loans Snapshot**: You will receive, you owe, and overdue item list.
11. **Group Expenses Snapshot**: Owed to you, you owe, and net split position.
12. **Upcoming (Next 30 Days)**: Recurring bills, EMIs, and credit card statement dues sorted by due date.
13. **Recent Transactions**: Last 10 inflows, expenses, and transfers (responsive table on desktop, compact cards on mobile).
14. **AI Financial Insights & Advisor**: 3 number-grounded insights, 1 recommended next step, and an `'Ask AI'` button opening the contextual `AiAdvisorDrawer` (plus dedicated `/advisor` page).
15. **Financial Health Score (0–100)**: Animated radial gauge backed by 5 weighted pillars — Savings Rate (30), Budget Discipline (25), Credit Utilization (20), Liquid Runway (15), and Payment Timeliness (10).

## Layout Persistence & UX

- Responsive CSS grid: `1` column on mobile, `2` columns on tablet (`md:`), `12` columns on desktop (`xl:`).
- Each widget is wrapped in `WidgetFrame` with a widget-level `ErrorBoundary`, dedicated skeleton, retryable `ErrorState`, drag-to-reorder handle, and Hide toggle.
- Accessible reorder/visibility controls are also available in `CustomizeLayoutDrawer` with optimistic updates and automatic rollback on failure.
- Mobile pull-to-refresh gesture via `usePullToRefresh`.

# Investments Module

Tracks multi-asset investment holdings, live market quotes, realized & unrealized P&L, XIRR, SIP schedules, watchlists, market news with sentiment tags, and grounded AI move explanations.

## Models (`src/modules/investments/model.ts`)

- **Holding (`investment_holdings`)**: `userId`, `assetType` (`stock | mutual_fund | etf | crypto | gold | silver | fd | rd | ppf | nps | bond | real_estate | other`), `symbol`, `name`, `exchange`, `quantity`, `avgBuyPrice` (integer minor units), `currency`, `accountId`, `notes`, optional `fixedReturn` schedule, optional `sip` schedule, `lossAlertThresholdPercent`, `autoPostIncome`, `deletedAt`.
- **InvestmentTransaction (`investment_transactions`)**: `userId`, `holdingId`, `type` (`buy | sell | dividend | sip | interest`), `quantity`, `price` (minor units), `fees` (minor units), `date` (UTC), `accountId`, `linkedIncomeId`, `deletedAt`.
- **PriceSnapshot (`price_snapshots`)**: Shared symbol quote history (`symbol`, `assetType`, `exchange`, `currency`, `price`, `change`, `changePercent`, `provider`, `fetchedAt`) with a 400-day TTL index and stale fallback support.
- **Watchlist (`investment_watchlists`)**: Per-user `symbols[]` list.
- **InvestmentAlert (`investment_alerts`)**: Deduplicated (`idempotencyKey`) in-app loss alerts & SIP reminders.

## Pluggable MarketDataService (`src/modules/investments/market-data.ts`)

AI never invents prices. Every live quote flows through Redis cache -> ordered provider adapters -> MongoDB `PriceSnapshot` stale fallback (`isStale: true`):

| Asset Class | Primary Provider | Fallback Providers | Redis TTL |
| --- | --- | --- | --- |
| Indian & Global Stocks / ETFs | Yahoo Finance v8 (`.NS` / `.BO` auto-mapping) | Twelve Data (`TWELVE_DATA_API_KEY`), Alpha Vantage (`ALPHA_VANTAGE_API_KEY`) | 60s |
| Indian Mutual Funds (AMFI Code) | `api.mfapi.in` | AMFI India `NAVAll.txt` (6h Redis map) | 6h |
| Crypto | CoinGecko (`COINGECKO_API_KEY` optional) | Yahoo Finance `{SYMBOL}-USD` | 60s |
| Gold & Silver | Yahoo COMEX futures (`GC=F` / `SI=F`) -> gram via FX | `goldprice.org` XAU/XAG | 5m |
| Forex | `open.er-api.com` | `api.frankfurter.app` | 1h |
| Fixed Return (`fd`, `rd`, `ppf`, `nps`, `bond`) | Deterministic pure compounding math (`calculateFixedReturnValuation`) | — | N/A |

## Endpoints

- `GET / POST /api/investments/holdings`
- `GET / PATCH / DELETE /api/investments/holdings/[id]?range=1D|1W|1M|1Y|ALL`
- `GET / POST /api/investments/transactions` & `DELETE /api/investments/transactions/[id]`
- `GET /api/investments/portfolio?refresh=true`
- `GET / POST /api/investments/prices` (single quote + history / batch quotes)
- `GET / POST / DELETE /api/investments/watchlist`
- `GET /api/investments/news?symbol=...&limit=...` (NewsAPI primary if `NEWS_API_KEY` set, Google News RSS fallback, 30m Redis cache)
- `POST /api/investments/[id]/analyze` (`AI_STRICT` rate-limited; strips PII, sends only real numbers + headlines, always includes `'Educational information, not financial advice.'`)
- `PATCH /api/investments/alerts` (mark alerts read)
- `GET / POST /api/cron/investments-refresh` (scheduled every 4h in `vercel.json`, `CRON_SECRET` verified with `crypto.timingSafeEqual`)

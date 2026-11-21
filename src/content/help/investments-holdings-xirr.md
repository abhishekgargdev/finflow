---
slug: investments-holdings-xirr
title: Tracking Holdings, Cost Basis & XIRR Returns
category: investments
summary: Record buys, sells, and dividends across stocks, mutual funds, ETFs, crypto, and metals with accurate XIRR math.
keywords: investments, xirr, portfolio, holdings, stocks, mutual funds, nav, pnl, cost basis
updatedAt: 2026-12-15
readMinutes: 4
related: investments-sips-alerts, accounts-balances-transfers, ai-privacy-disclaimers
---

# Tracking Holdings, Cost Basis & XIRR Returns

FinFlow tracks market-traded assets alongside your non-market **Net Worth** holdings (real estate, vehicles, physical gold) so you see your full financial picture in one place.

## Recording Investment Transactions

1. Open **Investments** and add a holding (equity, ETF, mutual fund, crypto, gold/silver, or fixed deposit).
2. Log **Buy**, **Sell**, or **Dividend** transactions linked to the settlement account. FinFlow updates both your holding units/average cost and your linked cash account inside a single database transaction.

## Understanding XIRR vs Absolute Return

- **Absolute P&L** shows total gain or loss relative to invested principal.
- **XIRR (Extended Internal Rate of Return)** accounts for the exact calendar date of every buy, SIP installment, dividend, and partial sale—giving you a true annualized return comparable across investments.

## Live Market Quotes & Caching

Market prices and Indian mutual fund NAVs are fetched from live sources and cached in Redis (60 seconds for stocks/ETFs/crypto, 5 minutes for metals, 6 hours for AMFI mutual fund NAVs) for fast page loads.

> Educational information, not financial advice.

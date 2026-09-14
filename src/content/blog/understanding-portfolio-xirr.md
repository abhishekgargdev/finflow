---
title: Understanding True Portfolio XIRR Across Monthly SIPs
excerpt: Absolute return hides timing. Learn how FinFlow computes annualized XIRR across irregular SIPs, lump-sum buys, dividends, and partial redemptions.
publishedAt: 2026-11-29
author: FinFlow Product Team
tags: Investments, XIRR, Personal Finance
---

## Why simple return misleads SIP investors

Suppose you invested ₹10,000 every month for 12 months (₹1,20,000 total) and your portfolio is now worth ₹1,32,000. Simple absolute return says `+10%`. Yet your first installment worked for 12 months while your last installment worked for only 1 month — meaning your annualized rate of return (XIRR) is significantly higher than 10%.

## How XIRR solves uneven cash flows

Extended Internal Rate of Return (XIRR) discounts every dated cash outflow (buys and SIPs) and inflow (dividends, partial sales, and current market valuation) back to a single annualized compounding rate.

### Inside FinFlow's XIRR engine

1. **Pure-function math**: Our Newton-Raphson solver with bisection fallback lives in an isolated, unit-tested TypeScript module.
2. **Real cash-flow ledger**: Every buy, sell, and SIP transaction timestamp is stored in UTC so day-count fractions stay accurate regardless of timezone.
3. **Cached live quotes**: Scheduled cron jobs refresh market quotes and mutual fund NAVs into Upstash Redis so portfolio pages load fast without burning API quotas.

> Educational information, not financial advice. Always verify tax lots and official statements with your broker or registrar.

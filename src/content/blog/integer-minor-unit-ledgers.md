---
title: Why FinFlow Stores Every Rupee as an Integer Minor Unit
excerpt: Floating-point rounding bugs silently corrupt personal finance spreadsheets. Here is how integer paise/cent ledgers and MongoDB transactions keep balances mathematically exact.
publishedAt: 2026-11-18
author: FinFlow Engineering
tags: Architecture, Ledger, Engineering
---

## The hidden cost of floating-point money

In JavaScript, evaluating `0.1 + 0.2` yields `0.30000000000000004`. Across a single coffee expense that looks harmless. Across 2,400 annual expenses, 12 monthly SIP installments, split group bills, and multi-account transfers, tiny IEEE-754 drift compounds into mismatched balances that erode trust in your numbers.

## Integer minor units by rule

Every monetary value in FinFlow is stored as an integer count of minor units (paise for INR, cents for USD/EUR/GBP) alongside an ISO currency code. Formatting happens strictly at the presentation edge through our `formatMoney()` helper.

### What that unlocks

- **Deterministic totals**: Summing expenses, category budgets, and group split shares always reconciles down to the last paisa.
- **Exact group splits**: When splitting ₹1,000 three ways, our split calculator distributes the remaining 1 paisa deterministically so shares always sum to the exact bill total.
- **Transactional safety**: Every operation that changes balances — income, expense, transfer, loan repayment, settlement, or investment buy/sell — runs inside a MongoDB multi-document transaction.

## Practical takeaway

Whether you track finances in FinFlow or build internal finance tools, keeping storage in integer minor units and isolating formatting to the UI eliminates an entire class of silent accounting defects.

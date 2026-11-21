---
slug: accounts-balances-transfers
title: Managing Accounts, Transfers & Balance Integrity
category: accounts
summary: Understand how FinFlow maintains atomic balances across bank accounts, wallets, and account-to-account transfers.
keywords: accounts, balance, transfers, transaction, opening balance, archive, reorder
updatedAt: 2026-12-15
readMinutes: 3
related: accounts-credit-cards-reconciliation, getting-started-quickstart, security-trash-activity-log
---

# Managing Accounts, Transfers & Balance Integrity

Every financial record in FinFlow ties back to an account so your net worth and cash balances stay reconciled at all times.

## Supported Account Types

- **Bank / Checking & Savings**: Everyday salary, UPI, and NEFT/IMPS accounts.
- **Cash & Wallets**: Physical cash-on-hand or prepaid wallets.
- **Credit Cards**: Revolving balances with credit limit and billing cycle tracking.
- **Investment / Demat Cash**: Cash parked in brokerage or mutual fund accounts.

## How Transfers Work

When moving money between your own accounts (such as paying a credit card bill or moving cash from checking to savings):

1. Open **Accounts → Transfer** (or use **Transfer** from the `Ctrl/Cmd + K` command palette).
2. Select the source account, destination account, amount, and date.
3. FinFlow debits the source and credits the destination inside a single atomic MongoDB transaction. Transfers are excluded from income and expense totals so your savings rate stays accurate.

## Editing or Deleting Linked Transactions

If you edit an expense amount, switch its account, or soft-delete it into **Trash**, FinFlow automatically calculates the exact integer delta and reverses or reapplies the balance impact inside a transaction. Restoring a record from **Trash** reapplies the same balance delta only if the linked account is still active.

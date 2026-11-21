---
slug: getting-started-quickstart
title: Quickstart: Setting Up Your FinFlow Workspace
category: getting-started
summary: Configure your primary currency, create opening accounts, and start tracking cash flow in under five minutes.
keywords: onboarding, setup, currency, timezone, quick add, pwa, dashboard
updatedAt: 2026-12-15
readMinutes: 4
related: getting-started-budgets-goals, accounts-balances-transfers, imports-excel-csv-wizard
---

# Quickstart: Setting Up Your FinFlow Workspace

Welcome to FinFlow. Every balance, ledger transaction, and report in your workspace uses exact integer minor units (paise/cents) so totals never drift from rounding errors.

## 1. Confirm Currency & Timezone

Open **Settings → Preferences** (or run **Guided Setup** at `/onboarding`) to verify:

- **Default Currency**: Defaults to `INR (₹)`, with full multi-currency support (`USD`, `EUR`, `GBP`, `AED`, `SGD`, `AUD`, `CAD`, `JPY`).
- **Timezone**: All records are stored in UTC on the server and rendered in your selected timezone so month boundaries and bill due dates always match your local calendar.

## 2. Add Your Active Accounts

Go to **Accounts** and add your primary checking/savings accounts, cash wallet, UPI wallet, and credit cards with their current opening balances.

- When you record an **Expense**, FinFlow atomically reduces the linked account balance inside a database transaction.
- When you record **Income**, FinFlow atomically increases the linked account balance.
- **Transfers** move money between two accounts without distorting your income or expense totals.

## 3. Capture Transactions Fast

- Press `Alt + E` anywhere to open **Quick Add Expense**, or `Alt + I` for **Quick Add Income**.
- Press `Ctrl + K` (or `Cmd + K` on macOS) to launch the **Global Search & Command Palette** to jump to any page, transaction, holding, or action.
- If you go offline, FinFlow queues your new entries locally in IndexedDB and replays them automatically once connectivity returns.

## 4. Install FinFlow as a PWA

Click **Install App** in your browser address bar or inside the mobile top bar to pin FinFlow to your home screen with offline fallback and Web Push notifications.

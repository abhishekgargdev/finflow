---
slug: security-trash-activity-log
title: Trash Recovery & Activity Audit Log
category: security
summary: Restore soft-deleted records with balance consistency within 30 days and inspect field-level audit history.
keywords: trash, recycle bin, restore, soft delete, activity log, audit, history, privacy
updatedAt: 2026-12-15
readMinutes: 3
related: security-2fa-sessions, accounts-balances-transfers, getting-started-quickstart
---

# Trash Recovery & Activity Audit Log

Accidental deletions happen. FinFlow soft-deletes financial records first so you have a 30-day safety net before permanent cleanup.

## Restoring Records from Trash

Open **Trash** from the sidebar to see soft-deleted items across expenses, income, accounts, budgets, bills, loans, holdings, assets, liabilities, and documents:

- Each item displays its remaining days before automatic 30-day purge.
- Clicking **Restore** brings the record back and—for expenses, income, transfers, or account-linked items—re-applies the exact balance impact inside a MongoDB transaction.
- Clicking **Delete Forever** permanently removes the record (and any associated stored file) after explicit confirmation.

## Auditing Changes in Activity Log

Visit **Activity Log** to review a chronological trail of creates, updates, deletes, restores, logins, imports, and exports. Click any row (or open the **History** drawer on supported records) to inspect field-level before/after diffs with sensitive credentials and PII automatically redacted.

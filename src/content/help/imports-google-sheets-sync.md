---
slug: imports-google-sheets-sync
title: Connecting & Syncing with Google Sheets
category: imports
summary: Authorize least-privilege Google Sheets access, sync all nine workspace tabs, and manage OAuth tokens securely.
keywords: google sheets, oauth, spreadsheet, sync, backup, drive, export
updatedAt: 2026-12-15
readMinutes: 4
related: imports-excel-csv-wizard, security-2fa-sessions, accounts-balances-transfers
---

# Connecting & Syncing with Google Sheets

Keep a live, structured spreadsheet mirror of your FinFlow workspace in your own Google Drive.

## Least-Privilege Permissions

FinFlow requests only narrow Google Workspace scopes (`spreadsheets` and `drive.file`) so it can create and update its own **`FinFlow Data`** workbook without reading unrelated files in your Google Drive.

## What Gets Synced

Each manual or scheduled sync refreshes nine dedicated tabs in batches of up to 5,000 rows:

- `Summary` (with live formulas and an embedded monthly overview chart)
- `Accounts`, `Expenses`, `Income`, `Budgets`, `Bills`, `Loans`, `Investments`, and `Net Worth`

## Disconnecting or Re-Authorizing

Stored OAuth refresh tokens are encrypted at rest with AES-256-GCM. If you revoke access from your Google Account security page, FinFlow automatically detects the expired token and prompts you to reconnect from **Import & Export → Google Sheets** or **Settings → Integrations**.

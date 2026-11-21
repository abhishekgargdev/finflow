---
slug: imports-excel-csv-wizard
title: Importing Bank Statements via Excel & CSV
category: imports
summary: Use the guided column-mapping wizard, preview validation errors, and commit or roll back bulk imports safely.
keywords: excel, xlsx, csv, import, mapping, rollback, template, duplicate detection
updatedAt: 2026-12-15
readMinutes: 4
related: imports-google-sheets-sync, getting-started-quickstart, accounts-credit-cards-reconciliation
---

# Importing Bank Statements via Excel & CSV

FinFlow includes a multi-step Excel (`.xlsx`) and `.csv` importer designed for bank statements and legacy spreadsheets.

## Step-by-Step Import Flow

1. Navigate to **Import & Export** and optionally download the pre-formatted **FinFlow Excel Template**.
2. Upload your `.xlsx` or `.csv` file. FinFlow parses the sheet headers and previews the first rows without writing anything to your database yet.
3. **Map Columns**: Match columns such as Date, Description/Merchant, Amount, Type, Account, and Category.
4. **Validate**: FinFlow checks every row for valid dates, positive minor-unit amounts, recognized accounts, and potential duplicate transactions. If any rows fail validation, download the **Error Report** to fix them cleanly.
5. **Commit**: Confirm the import to insert valid transactions and update account balances atomically.

## Safe Rollbacks & Exports

- Every completed import job is logged in **Import History**. You can inspect row counts or restore from an automatic pre-import snapshot if a statement was mapped incorrectly.
- Formula cells (`=`, `+`, `-`, `@`) are neutralized on CSV/Excel exports to protect against spreadsheet formula injection.

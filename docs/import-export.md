# Import/Export & Backup Module

FinFlow's Import/Export module provides guided Excel (`.xlsx`) and CSV (`.csv`) bulk importing, styled single- and multi-sheet Excel exports, streamed CSV exports, and full-data JSON backup and restore.

## Capabilities

1. **Personalized Sample Templates (`GET /api/import/template?type=...`)**
   - Supports `income`, `expenses`, `accounts`, `categories`, `loans`, `investments`, and `all`.
   - Built with `exceljs`: frozen dark-navy headers, realistic example rows, currency/date formats, an `Instructions` sheet documenting every column, and a hidden `_Lookups` sheet driving Excel dropdown data validation from the user's own FinFlow accounts and categories.
2. **Guided 6-Step Import Wizard (`/import-export`)**
   - **Step 1 (Upload)**: Drag-and-drop `.xlsx` or `.csv` up to **5 MB** (5,000 rows max) with extension, size, and ZIP magic-byte validation.
   - **Step 2 (Map Columns — `POST /api/import/parse`)**: Server-side parsing with multi-sheet selector and synonym-based column auto-detection.
   - **Step 3 (Validate & Fix — `POST /api/import/validate`)**: Per-row Zod validation surfacing cell-level errors and warnings with inline cell editing, row skip/include controls, and re-validation.
   - **Step 4 (Duplicates)**: Matches date + integer minor-unit amount + merchant/source + account (and natural keys for accounts, categories, loans, investments) with `skip`, `overwrite`, or `import_anyway`.
   - **Step 5 (Resolve Unknowns)**: Map unknown accounts or categories to existing workspace items, auto-create them inside the commit transaction, or skip affected rows.
   - **Step 6 (Transactional Commit — `POST /api/import/commit`)**: Executes in 100-row batches inside a MongoDB ACID transaction, updates account balances atomically (including credit card used limits), invalidates Redis caches, records an `ImportJob`, and offers a downloadable `.xlsx` error report (`POST /api/import/error-report`) for any failed rows.
3. **Import History & Atomic Undo (`GET /api/import/jobs`, `POST /api/import/jobs/[id]/undo`)**
   - Tracks every spreadsheet import and JSON backup restore in the `import_jobs` collection.
   - Undoing a job atomically soft-deletes all created records (and auto-created accounts/categories) and reverses all account balance deltas inside a MongoDB transaction.
4. **Filtered Excel & Streamed CSV Exports (`GET /api/export`)**
   - Supports `income`, `expenses`, `accounts`, `categories`, `budgets`, `loans`, `investments`, `groups`, `all` (multi-sheet `.xlsx` full backup), and `backup` (JSON).
   - Filters by `from`, `to`, `accountId`, and `categoryId`.
   - `.xlsx` workbooks include a `Summary` sheet, frozen headers, auto column widths, currency/date formats, and live `=SUM(...)` totals rows.
   - `.csv` exports stream chunks via `ReadableStream` with UTF-8 BOM.
   - **Formula Injection Protection**: Any exported text cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with a single quote (`'`).
5. **Full-Data JSON Backup & Restore (`GET /api/export?type=backup&format=json`, `POST /api/import/restore`)**
   - Exports a versioned JSON envelope (`schemaVersion: "1.0.0"`) scoped strictly to the signed-in user (no password hashes or tokens).
   - Restores in `merge` or `replace` mode inside a MongoDB transaction, remapping internal IDs cleanly and recording an undoable `ImportJob`.

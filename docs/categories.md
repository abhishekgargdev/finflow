# FinFlow Categories & Tags Module

## Overview

The Categories module provides two-level income and expense taxonomy management, optional monthly budgets in integer minor units, India-tailored default category seeding, transactional category merging, safe deletion with reassignment or archiving, and color-coded Tags.

## Data Models

### `Category` (`categories` collection)
- `userId`: string (scoped strictly from session, indexed)
- `name` / `normalizedName`: unique case-insensitive per `(userId, type)` among non-deleted records via partial unique index
- `type`: `'income' | 'expense'`
- `icon`: curated `lucide-react` key (`CATEGORY_ICON_KEYS`)
- `color`: centralized FinFlow palette token (`CATEGORY_COLOR_KEYS`)
- `parentId`: nullable level-1 parent ID (maximum 2 levels enforced server-side)
- `budget`: optional monthly budget in integer minor units (`paise`/`cents`)
- `isDefault`, `isArchived`, `sortOrder`, `deletedAt`, timestamps

### `Tag` (`tags` collection)
- `userId`, `name`, `normalizedName` (unique per `userId` where `deletedAt: null`), `color`, `deletedAt`, timestamps

## India Default Seed List

- **Expense (19)**: Food, Groceries, Rent, Transport, Fuel, Bills and Utilities, Mobile and Internet, Shopping, Health, Insurance, Education, Entertainment, Travel, EMI and Loans, Investments, Gifts and Donations, Personal Care, Subscriptions, Other.
- **Income (9)**: Salary, Business, Freelance, Interest, Dividend, Rental, Refund, Gift, Other.

## API Endpoints

| Method | Endpoint | Behavior |
| :--- | :--- | :--- |
| `GET` | `/api/categories` | Paginated, searchable, filterable, sortable flat list |
| `POST` | `/api/categories` | Create category with uniqueness & 2-level depth validation |
| `GET` | `/api/categories/tree` | 2-level tree with rolled-up monthly spending & budget ring metrics (`?month=YYYY-MM&type=...&includeArchived=...`) |
| `POST` | `/api/categories/merge` | Transactionally re-assigns transactions & subcategories from source to target, soft-deletes source |
| `POST` | `/api/categories/seed` | Idempotently seeds India default categories for the signed-in user |
| `GET` | `/api/categories/[id]` | Category detail with subcategories and current-month progress |
| `PATCH` | `/api/categories/[id]` | Update metadata, parent, budget, archive state, or restore soft-deleted record |
| `DELETE` | `/api/categories/[id]` | Safe delete: rejects with `409 Conflict` if in use unless `?reassignToCategoryId=<id>` or `?archiveOnly=true` is supplied |
| `GET` / `POST` | `/api/tags` | Paginated tag list & tag creation |
| `PATCH` / `DELETE` | `/api/tags/[id]` | Update tag or soft-delete & detach from linked transactions |

## Reusable UI Components

- `IconColorPicker` & `ColorPicker` (`src/components/common/icon-color-picker.tsx`): reusable across Categories, Accounts, Budgets, and Goals.
- `CategoryIcon` (`src/components/common/category-icon.tsx`) & `BudgetProgressRing` (`src/modules/categories/components/budget-progress-ring.tsx`).

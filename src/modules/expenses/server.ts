/**
 * Server-only barrel for Expenses and Budgets (Mongoose models, repositories, services).
 */
export {
  BudgetModel,
  ExpenseModel,
  type BudgetDocument,
  type ExpenseAttachmentRecord,
  type ExpenseDocument,
  type ExpenseRecurrenceRuleRecord,
} from './model';
export {
  BudgetRepository,
  budgetRepository,
  ExpenseRepository,
  expenseRepository,
} from './repository';
export { budgetService, expenseService } from './service';

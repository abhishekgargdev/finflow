/**
 * Server-only barrel for the Income module (Mongoose model, repository, service).
 */
export {
  IncomeModel,
  type IncomeAttachmentRecord,
  type IncomeDocument,
  type IncomeRecurrenceRuleRecord,
} from './model';
export { incomeRepository, IncomeRepository, type IncomeSummaryAggregation } from './repository';
export { incomeService } from './service';

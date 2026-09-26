import { connectToDatabase } from '@/lib/mongoose';
import { AccountModel, type AccountDocument } from '@/modules/accounts/model';
import { ConversationModel, GoalModel } from '@/modules/advisor/model';
import { UserModel, type UserDocument, type UserOnboardingDocument } from '@/modules/auth/model';
import { CategoryModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { GoogleConnectionModel } from '@/modules/google-sheets/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel } from '@/modules/investments/model';
import { ChartDefinitionModel } from '@/modules/insights/model';
import { LoanModel } from '@/modules/loans/model';

export interface ChecklistSignalCounts {
  accountsCount: number;
  categoriesCount: number;
  expensesCount: number;
  budgetsCount: number;
  goalsCount: number;
  aiConversationsCount: number;
  customChartsCount: number;
  googleConnected: boolean;
}

export interface DemoCounts {
  accounts: number;
  categories: number;
  incomes: number;
  expenses: number;
  budgets: number;
  goals: number;
  loans: number;
  holdings: number;
}

export class OnboardingRepository {
  async findUserById(userId: string): Promise<UserDocument | null> {
    await connectToDatabase();
    return UserModel.findOne({ _id: userId, deletedAt: null }).lean<UserDocument | null>();
  }

  async updateUserOnboarding(
    userId: string,
    patch: {
      onboarding: Partial<UserOnboardingDocument>;
      currency?: string;
      timezone?: string;
    },
  ): Promise<UserDocument | null> {
    await connectToDatabase();
    const setFields: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(patch.onboarding)) {
      if (value !== undefined) {
        setFields[`onboarding.${key}`] = value;
      }
    }
    if (patch.currency) setFields.currency = patch.currency;
    if (patch.timezone) setFields.timezone = patch.timezone;

    return UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      { $set: setFields },
      { new: true },
    ).lean<UserDocument | null>();
  }

  async getChecklistSignals(userId: string): Promise<ChecklistSignalCounts> {
    await connectToDatabase();
    const baseFilter = { userId, deletedAt: null };

    const [
      accountsCount,
      categoriesCount,
      expensesCount,
      budgetsCount,
      goalsCount,
      aiConversationsCount,
      customChartsCount,
      googleConn,
    ] = await Promise.all([
      AccountModel.countDocuments({ ...baseFilter, isArchived: false }),
      CategoryModel.countDocuments({ ...baseFilter, isArchived: false }),
      ExpenseModel.countDocuments(baseFilter),
      BudgetModel.countDocuments(baseFilter),
      GoalModel.countDocuments(baseFilter),
      ConversationModel.countDocuments(baseFilter),
      ChartDefinitionModel.countDocuments(baseFilter),
      GoogleConnectionModel.findOne({ ...baseFilter, status: 'connected' })
        .select('_id')
        .lean(),
    ]);

    return {
      accountsCount,
      categoriesCount,
      expensesCount,
      budgetsCount,
      goalsCount,
      aiConversationsCount,
      customChartsCount,
      googleConnected: Boolean(googleConn),
    };
  }

  async getExistingAccounts(userId: string): Promise<AccountDocument[]> {
    await connectToDatabase();
    return AccountModel.find({ userId, deletedAt: null, isArchived: false })
      .sort({ sortOrder: 1, createdAt: 1 })
      .limit(25)
      .lean<AccountDocument[]>();
  }

  async getExistingCategoryNames(userId: string): Promise<string[]> {
    await connectToDatabase();
    const docs = await CategoryModel.find({ userId, deletedAt: null, isArchived: false })
      .select('name')
      .limit(100)
      .lean<{ name: string }[]>();
    return docs.map((d) => d.name);
  }

  async getDemoCounts(userId: string): Promise<DemoCounts> {
    await connectToDatabase();
    const filter = { userId, isDemo: true, deletedAt: null };

    const [accounts, categories, incomes, expenses, budgets, goals, loans, holdings] =
      await Promise.all([
        AccountModel.countDocuments(filter),
        CategoryModel.countDocuments(filter),
        IncomeModel.countDocuments(filter),
        ExpenseModel.countDocuments(filter),
        BudgetModel.countDocuments(filter),
        GoalModel.countDocuments(filter),
        LoanModel.countDocuments(filter),
        HoldingModel.countDocuments(filter),
      ]);

    return {
      accounts,
      categories,
      incomes,
      expenses,
      budgets,
      goals,
      loans,
      holdings,
    };
  }
}

export const onboardingRepository = new OnboardingRepository();

/**
 * FinFlow idempotent demo seed script.
 *
 * Usage:
 *   MONGODB_URI="mongodb+srv://..." SEED_DEMO_PASSWORD="YourStrongPassword1!" bun run seed
 *
 * Seeds a verified demo workspace (default: demo@finflow.app) with realistic accounts,
 * categories, income, expenses, budgets, loans, investments, goals, and documents.
 * Safe to re-run: exits early if the demo account already exists unless SEED_FORCE=true.
 */

import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { logger } from '@/lib/logger';
import { AccountModel } from '@/modules/accounts/model';
import { GoalModel } from '@/modules/advisor/model';
import { UserModel } from '@/modules/auth/model';
import { CategoryModel } from '@/modules/categories/model';
import { DocumentModel } from '@/modules/documents/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel, PriceSnapshotModel } from '@/modules/investments/model';
import { LoanModel } from '@/modules/loans/model';

const DEMO_EMAIL = (process.env.SEED_DEMO_EMAIL || 'demo@finflow.app').trim().toLowerCase();
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD;
const FORCE_RESEED = process.env.SEED_FORCE === 'true';

function daysAgo(days: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

async function runSeed(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required to run the seed script.');
  }
  if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8) {
    throw new Error(
      'SEED_DEMO_PASSWORD (min 8 characters) must be provided via environment variable.',
    );
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  logger.info('Connected to MongoDB for demo seeding');

  const existing = await UserModel.findOne({ email: DEMO_EMAIL }).lean();
  if (existing && !FORCE_RESEED) {
    logger.info('Demo user already exists; skipping seed (pass SEED_FORCE=true to recreate)', {
      email: DEMO_EMAIL,
    });
    await mongoose.disconnect();
    return;
  }

  if (existing && FORCE_RESEED) {
    const oldUserId = existing._id.toString();
    await Promise.all([
      AccountModel.deleteMany({ userId: oldUserId }),
      CategoryModel.deleteMany({ userId: oldUserId }),
      IncomeModel.deleteMany({ userId: oldUserId }),
      ExpenseModel.deleteMany({ userId: oldUserId }),
      BudgetModel.deleteMany({ userId: oldUserId }),
      LoanModel.deleteMany({ userId: oldUserId }),
      HoldingModel.deleteMany({ userId: oldUserId }),
      GoalModel.deleteMany({ userId: oldUserId }),
      DocumentModel.deleteMany({ userId: oldUserId }),
      UserModel.deleteOne({ _id: existing._id }),
    ]);
    logger.info('Cleared previous demo user records for reseed', { email: DEMO_EMAIL });
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const user = await UserModel.create({
    name: 'Aarav Sharma (Demo)',
    email: DEMO_EMAIL,
    passwordHash,
    role: 'user',
    emailVerified: true,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
  });
  const userId = user._id.toString();

  // 1. Categories
  const [catSalary, catFreelance, catFood, catHousing, catTransport, catUtilities] =
    await CategoryModel.insertMany([
      { userId, name: 'Salary', type: 'income', icon: 'briefcase', color: 'emerald', isDefault: true, sortOrder: 0 },
      { userId, name: 'Freelance', type: 'income', icon: 'laptop', color: 'sky', isDefault: true, sortOrder: 1 },
      { userId, name: 'Food & Dining', type: 'expense', icon: 'utensils', color: 'amber', isDefault: true, sortOrder: 0 },
      { userId, name: 'Housing & Rent', type: 'expense', icon: 'home', color: 'violet', isDefault: true, sortOrder: 1 },
      { userId, name: 'Transport', type: 'expense', icon: 'car', color: 'blue', isDefault: true, sortOrder: 2 },
      { userId, name: 'Utilities & Bills', type: 'expense', icon: 'zap', color: 'rose', isDefault: true, sortOrder: 3 },
    ]);

  // 2. Accounts (all balances in integer paise)
  const [acctHdfc, acctCard, acctCash, acctDemat] = await AccountModel.insertMany([
    {
      userId,
      name: 'HDFC Savings',
      type: 'bank',
      bankName: 'HDFC Bank',
      last4: '4821',
      currency: 'INR',
      openingBalance: 18500000,
      currentBalance: 24250000,
      color: 'blue',
      icon: 'landmark',
      isDefault: true,
      sortOrder: 0,
    },
    {
      userId,
      name: 'ICICI Coral Credit Card',
      type: 'credit_card',
      bankName: 'ICICI Bank',
      last4: '9042',
      currency: 'INR',
      openingBalance: 0,
      currentBalance: -1845000,
      creditLimit: 25000000,
      billingDay: 5,
      dueDay: 22,
      color: 'rose',
      icon: 'credit-card',
      sortOrder: 1,
    },
    {
      userId,
      name: 'Cash Wallet',
      type: 'cash',
      bankName: null,
      last4: null,
      currency: 'INR',
      openingBalance: 650000,
      currentBalance: 485000,
      color: 'emerald',
      icon: 'wallet',
      sortOrder: 2,
    },
    {
      userId,
      name: 'Zerodha Demat Cash',
      type: 'investment',
      bankName: 'Zerodha',
      last4: '1120',
      currency: 'INR',
      openingBalance: 3500000,
      currentBalance: 4200000,
      color: 'violet',
      icon: 'trending-up',
      sortOrder: 3,
    },
  ]);

  // 3. Income entries (paise)
  await IncomeModel.insertMany([
    {
      userId,
      accountId: acctHdfc._id.toString(),
      categoryId: catSalary._id.toString(),
      amount: 14500000,
      currency: 'INR',
      date: daysAgo(12),
      title: 'Monthly Salary — Product Engineering',
      notes: 'Net post-TDS salary credit',
      tags: ['salary', 'recurring'],
      isRecurring: true,
      recurrenceRule: { frequency: 'monthly', interval: 1, startDate: daysAgo(90), endDate: null, nextRunAt: daysFromNow(18) },
      status: 'received',
    },
    {
      userId,
      accountId: acctHdfc._id.toString(),
      categoryId: catFreelance._id.toString(),
      amount: 3200000,
      currency: 'INR',
      date: daysAgo(6),
      title: 'Design Systems Advisory Retainer',
      notes: 'Invoice #FF-2026-04',
      tags: ['consulting'],
      isRecurring: false,
      status: 'received',
    },
    {
      userId,
      accountId: acctHdfc._id.toString(),
      categoryId: catSalary._id.toString(),
      amount: 14500000,
      currency: 'INR',
      date: daysAgo(42),
      title: 'Monthly Salary — Product Engineering',
      notes: 'Previous month salary',
      tags: ['salary'],
      isRecurring: false,
      status: 'received',
    },
  ]);

  // 4. Expense entries (paise)
  await ExpenseModel.insertMany([
    {
      userId,
      accountId: acctHdfc._id.toString(),
      categoryId: catHousing._id.toString(),
      amount: 3200000,
      currency: 'INR',
      date: daysAgo(10),
      merchant: 'Prestige Lakeside Rent',
      notes: 'Monthly apartment rent via NEFT',
      tags: ['rent', 'fixed'],
      paymentMethod: 'bank_transfer',
      isRecurring: true,
      recurrenceRule: { frequency: 'monthly', interval: 1, startDate: daysAgo(90), endDate: null, nextRunAt: daysFromNow(20) },
    },
    {
      userId,
      accountId: acctCard._id.toString(),
      categoryId: catFood._id.toString(),
      amount: 185000,
      currency: 'INR',
      date: daysAgo(2),
      merchant: 'Swiggy Instamart',
      notes: 'Weekly groceries & produce',
      tags: ['groceries'],
      paymentMethod: 'credit_card',
    },
    {
      userId,
      accountId: acctHdfc._id.toString(),
      categoryId: catUtilities._id.toString(),
      amount: 245000,
      currency: 'INR',
      date: daysAgo(4),
      merchant: 'BESCOM Electricity & ACT Fibernet',
      notes: 'Power + 300Mbps broadband',
      tags: ['bills'],
      paymentMethod: 'upi',
    },
    {
      userId,
      accountId: acctCash._id.toString(),
      categoryId: catTransport._id.toString(),
      amount: 92000,
      currency: 'INR',
      date: daysAgo(1),
      merchant: 'Uber Airport Transfer',
      notes: 'Terminal 2 drop',
      tags: ['travel'],
      paymentMethod: 'upi',
    },
  ]);

  // 5. Budgets
  await BudgetModel.insertMany([
    { userId, categoryId: null, period: 'monthly', amount: 8500000, alertThreshold: 80 },
    { userId, categoryId: catFood._id.toString(), period: 'monthly', amount: 1500000, alertThreshold: 80 },
    { userId, categoryId: catTransport._id.toString(), period: 'monthly', amount: 800000, alertThreshold: 80 },
  ]);

  // 6. Loans
  await LoanModel.insertMany([
    {
      userId,
      direction: 'lent',
      counterparty: { name: 'Rohan Mehta', normalizedName: 'rohan mehta', phone: '+919876543210', email: null },
      principal: 2500000,
      currency: 'INR',
      interestType: 'none',
      interestRate: 0,
      startDate: daysAgo(35),
      dueDate: daysFromNow(15),
      status: 'active',
      emi: null,
      notes: 'Short-term travel deposit split',
      attachments: [],
      notifyCounterpartyOnOverdue: false,
      lastOverdueNotifiedAt: null,
    },
    {
      userId,
      direction: 'borrowed',
      counterparty: { name: 'HDFC Home Appliance EMI', normalizedName: 'hdfc home appliance emi', phone: null, email: null },
      principal: 6000000,
      currency: 'INR',
      interestType: 'simple',
      interestRate: 9.5,
      startDate: daysAgo(60),
      dueDate: daysFromNow(300),
      status: 'active',
      emi: { amount: 525000, frequency: 'monthly', totalInstallments: 12 },
      notes: 'No-cost EMI plan',
      attachments: [],
      notifyCounterpartyOnOverdue: false,
      lastOverdueNotifiedAt: null,
    },
  ]);

  // 7. Investments + Price Snapshots
  await HoldingModel.insertMany([
    {
      userId,
      assetType: 'stock',
      symbol: 'RELIANCE.NS',
      name: 'Reliance Industries Ltd',
      exchange: 'NSE',
      quantity: 25,
      avgBuyPrice: 282000,
      currency: 'INR',
      accountId: acctDemat._id.toString(),
      notes: 'Long-term core equity position',
      fixedReturn: null,
      sip: null,
      lossAlertThresholdPercent: 12,
      autoPostIncome: false,
      lastLossAlertAt: null,
      lastSipRemindedAt: null,
    },
    {
      userId,
      assetType: 'etf',
      symbol: 'NIFTYBEES.NS',
      name: 'Nippon India ETF Nifty 50 BeES',
      exchange: 'NSE',
      quantity: 420,
      avgBuyPrice: 24800,
      currency: 'INR',
      accountId: acctDemat._id.toString(),
      notes: 'Monthly index SIP',
      fixedReturn: null,
      sip: { amountMinor: 1500000, dayOfMonth: 5, active: true },
      lossAlertThresholdPercent: 10,
      autoPostIncome: false,
      lastLossAlertAt: null,
      lastSipRemindedAt: null,
    },
  ]);

  await PriceSnapshotModel.bulkWrite([
    {
      updateOne: {
        filter: { symbol: 'RELIANCE.NS', assetType: 'stock' },
        update: {
          $set: {
            priceMinor: 298500,
            previousCloseMinor: 294200,
            changePercent: 1.46,
            currency: 'INR',
            source: 'seed',
            fetchedAt: new Date(),
          },
        },
        upsert: true,
      },
    },
    {
      updateOne: {
        filter: { symbol: 'NIFTYBEES.NS', assetType: 'etf' },
        update: {
          $set: {
            priceMinor: 27150,
            previousCloseMinor: 26980,
            changePercent: 0.63,
            currency: 'INR',
            source: 'seed',
            fetchedAt: new Date(),
          },
        },
        upsert: true,
      },
    },
  ]);

  // 8. Goals
  await GoalModel.insertMany([
    {
      userId,
      name: '6-Month Emergency Runway',
      targetMinor: 50000000,
      currentMinor: 24250000,
      currency: 'INR',
      deadline: daysFromNow(270),
      linkedAccountId: acctHdfc._id.toString(),
      monthlyContributionMinor: 3500000,
      status: 'active',
      notes: 'Keep liquid in savings + overnight fund',
      aiPlan: null,
    },
    {
      userId,
      name: 'Japan Autumn Trip 2027',
      targetMinor: 35000000,
      currentMinor: 9500000,
      currency: 'INR',
      deadline: daysFromNow(365),
      linkedAccountId: null,
      monthlyContributionMinor: 2000000,
      status: 'active',
      notes: 'Flights, JR Pass, and Kyoto stay',
      aiPlan: null,
    },
  ]);

  // 9. Financial Documents
  await DocumentModel.insertMany([
    {
      userId,
      title: 'HDFC Ergo Comprehensive Health Policy',
      type: 'policy',
      tags: ['insurance', 'health', '80d'],
      linkedEntity: { type: 'account', id: acctHdfc._id.toString() },
      file: {
        url: '/api/documents',
        storageKey: `seed/${userId}/health-policy-sample.pdf`,
        storageProvider: 'local',
        name: 'hdfc-ergo-policy-2026.pdf',
        size: 482140,
        mimeType: 'application/pdf',
      },
      expiryDate: daysFromNow(21),
      expiryReminderSentAt: null,
      notes: 'Annual renewal due next month — check Section 80D receipt.',
      deletedAt: null,
    },
    {
      userId,
      title: 'FY 2025-26 ITR-V Acknowledgement',
      type: 'tax',
      tags: ['tax', 'itr', 'fy25-26'],
      linkedEntity: null,
      file: {
        url: '/api/documents',
        storageKey: `seed/${userId}/itr-v-sample.pdf`,
        storageProvider: 'local',
        name: 'itr-v-fy25-26.pdf',
        size: 194820,
        mimeType: 'application/pdf',
      },
      expiryDate: null,
      expiryReminderSentAt: null,
      notes: 'Verified electronically via Aadhaar OTP.',
      deletedAt: null,
    },
  ]);

  logger.info('FinFlow demo workspace seeded successfully', {
    email: DEMO_EMAIL,
    userId,
  });

  await mongoose.disconnect();
}

runSeed().catch(async (error) => {
  logger.error('FinFlow seed script failed', { error });
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});

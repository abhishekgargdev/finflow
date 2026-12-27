import bcrypt from 'bcryptjs';
import mongoose, { Types } from 'mongoose';
import { AUTH_CONFIG } from '@/constants/app';
import {
  CATEGORY_COLOR_KEYS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type CategoryIconKey,
  type CategoryTone,
} from '@/constants/categories';
import type { CurrencyCode } from '@/constants/currencies';
import type { PaymentMethod } from '@/constants/expenses';
import type { AssetType, CompoundingFrequency, InvestmentExchange } from '@/constants/investments';
import type { LiabilityType, PhysicalAssetType } from '@/constants/networth';
import { DEFAULT_PAYMENT_METHOD_ITEMS } from '@/constants/settings';
import { AccountModel, TransferModel } from '@/modules/accounts/model';
import { GoalModel, InsightModel } from '@/modules/advisor/model';
import { AuthTokenModel, LoginHistoryModel, UserModel } from '@/modules/auth/model';
import { BillModel, BillPaymentModel } from '@/modules/bills/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';
import {
  HoldingModel,
  InvestmentTransactionModel,
  PriceSnapshotModel,
  WatchlistModel,
} from '@/modules/investments/model';
import { LoanModel, LoanNotificationModel, LoanPaymentModel } from '@/modules/loans/model';
import { AssetModel, LiabilityModel, NetWorthSnapshotModel } from '@/modules/networth/model';
import { UserSettingsModel } from '@/modules/settings/model';
import { WorkspaceMemberModel, WorkspaceModel } from '@/modules/workspaces/model';

/**
 * Standalone, idempotent seed script for FinFlow.
 *
 * Usage:
 *   npm run seed                  # Skips users whose @yopmail.com email already exists
 *   npm run seed -- --force       # Deletes and recreates data for seeded @yopmail.com users
 *   SEED_FORCE=true npm run seed  # Same as --force
 */

const SHARED_PASSWORD = 'Test@1234';
const TOTAL_MONTHS = 126; // 10.5 years dynamically anchored to the current date (>= 10 full years)
const FORCE_RESEED =
  process.argv.includes('--force') || process.env.SEED_FORCE?.toLowerCase() === 'true';

const MAJOR_TO_MINOR = 100;

interface HoldingBlueprint {
  assetType: AssetType;
  symbol: string;
  name: string;
  exchange: InvestmentExchange;
  monthlySipMajor: number;
  startPriceMajor: number;
  annualGrowthRate: number;
  volatility: number;
  dividendYieldAnnual: number;
  fixedReturn?: {
    annualRatePercent: number;
    compoundingFrequency: CompoundingFrequency;
  };
}

interface SeedUserProfile {
  name: string;
  email: string;
  role?: 'user' | 'admin';
  currency: CurrencyCode;
  numberFormat: 'indian' | 'international';
  dateFormat: 'DD MMM YYYY' | 'MM/DD/YYYY';
  timezone: string;
  language: 'en-IN' | 'en-US';
  workspaceName: string;
  seedKey: number;
  bankLabel: string;
  savingsLabel: string;
  cardLabel: string;
  walletLabel: string;
  cardCreditLimitMajor: number;
  startMonthlySalaryMajor: number;
  annualSalaryGrowth: number;
  bonusMonth: number; // 0-indexed (2 = March, 11 = December)
  bonusMultiplier: number;
  sideIncomeMonthlyAvgMajor: number;
  startRentMajor: number;
  annualRentGrowth: number;
  startGroceriesMajor: number;
  startDiningMajor: number;
  startUtilitiesMajor: number;
  startInternetMajor: number;
  startTransportMajor: number;
  startShoppingMajor: number;
  startHealthMajor: number;
  startInsuranceMonthlyMajor: number;
  startEntertainmentMajor: number;
  annualTravelBudgetMajor: number;
  savingsTransferRatio: number;
  openingBankMajor: number;
  openingSavingsMajor: number;
  openingCashMajor: number;
  openingWalletMajor: number;
  propertyName: string;
  propertyPurchaseMajor: number;
  propertyMonthsAgo: number;
  propertyAppreciationRate: number;
  vehicleName: string;
  vehiclePurchaseMajor: number;
  vehicleMonthsAgo: number;
  goldPhysicalGrams: number;
  goldUnitPurchaseMajor: number;
  activeLoan: {
    lender: string;
    label: string;
    type: LiabilityType;
    principalMajor: number;
    annualRatePercent: number;
    totalMonths: number;
    startedMonthsAgo: number;
  };
  friendlyLoan: {
    counterparty: string;
    direction: 'lent' | 'borrowed';
    principalMajor: number;
    monthsAgo: number;
    paidRatio: number;
    note: string;
  };
  closedLoan: {
    lender: string;
    principalMajor: number;
    annualRatePercent: number;
    startedMonthsAgo: number;
    totalMonths: number;
    note: string;
  };
  salaryTitle: string;
  bonusTitle: string;
  sideIncomeTitle: string;
  sideIncomeCategory: string;
  holdings: readonly HoldingBlueprint[];
  watchlist: readonly { symbol: string; name: string; assetType: AssetType; exchange: string }[];
  rentProvider: string;
  electricProvider: string;
  internetProvider: string;
  insuranceProvider: string;
  merchants: {
    groceries: readonly string[];
    dining: readonly string[];
    transport: readonly string[];
    shopping: readonly string[];
    health: readonly string[];
    entertainment: readonly string[];
    travel: readonly string[];
    personalCare: readonly string[];
    gifts: readonly string[];
  };
}

const SEED_USERS: readonly SeedUserProfile[] = [
  {
    name: 'Rahul Mehta',
    email: 'rahul.mehta@yopmail.com',
    currency: 'INR',
    numberFormat: 'indian',
    dateFormat: 'DD MMM YYYY',
    timezone: 'Asia/Kolkata',
    language: 'en-IN',
    workspaceName: 'Rahul Mehta Personal',
    seedKey: 1011,
    bankLabel: 'Primary Salary Bank',
    savingsLabel: 'Emergency Reserve Savings',
    cardLabel: 'Everyday Rewards Card',
    walletLabel: 'UPI Digital Wallet',
    cardCreditLimitMajor: 300000,
    startMonthlySalaryMajor: 82000,
    annualSalaryGrowth: 0.095,
    bonusMonth: 2,
    bonusMultiplier: 1.35,
    sideIncomeMonthlyAvgMajor: 14000,
    startRentMajor: 20000,
    annualRentGrowth: 0.055,
    startGroceriesMajor: 9500,
    startDiningMajor: 5500,
    startUtilitiesMajor: 3100,
    startInternetMajor: 1350,
    startTransportMajor: 4800,
    startShoppingMajor: 5800,
    startHealthMajor: 1800,
    startInsuranceMonthlyMajor: 2400,
    startEntertainmentMajor: 1700,
    annualTravelBudgetMajor: 65000,
    savingsTransferRatio: 0.14,
    openingBankMajor: 145000,
    openingSavingsMajor: 220000,
    openingCashMajor: 12000,
    openingWalletMajor: 6500,
    propertyName: '2BHK Residential Apartment',
    propertyPurchaseMajor: 4800000,
    propertyMonthsAgo: 64,
    propertyAppreciationRate: 6.5,
    vehicleName: 'Compact Sedan',
    vehiclePurchaseMajor: 1050000,
    vehicleMonthsAgo: 46,
    goldPhysicalGrams: 60,
    goldUnitPurchaseMajor: 4100,
    activeLoan: {
      lender: 'National Housing Finance',
      label: 'Home Loan',
      type: 'home_loan',
      principalMajor: 3400000,
      annualRatePercent: 8.4,
      totalMonths: 180,
      startedMonthsAgo: 64,
    },
    friendlyLoan: {
      counterparty: 'Karan Verma',
      direction: 'lent',
      principalMajor: 45000,
      monthsAgo: 7,
      paidRatio: 0.35,
      note: 'Short-term family relocation advance',
    },
    closedLoan: {
      lender: 'Metro Auto Finance',
      principalMajor: 480000,
      annualRatePercent: 9.2,
      startedMonthsAgo: 108,
      totalMonths: 48,
      note: 'Previous vehicle loan closed ahead of schedule',
    },
    salaryTitle: 'Monthly Salary Credit',
    bonusTitle: 'Annual Performance Bonus',
    sideIncomeTitle: 'Technical Consulting Fee',
    sideIncomeCategory: 'freelance',
    holdings: [
      {
        assetType: 'mutual_fund',
        symbol: 'NIFTY50IDX',
        name: 'Broad Market Index Fund',
        exchange: 'AMFI',
        monthlySipMajor: 8000,
        startPriceMajor: 112,
        annualGrowthRate: 0.115,
        volatility: 0.045,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'mutual_fund',
        symbol: 'FLEXICAPGR',
        name: 'Diversified Flexi-Cap Fund',
        exchange: 'AMFI',
        monthlySipMajor: 6000,
        startPriceMajor: 74,
        annualGrowthRate: 0.125,
        volatility: 0.055,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'stock',
        symbol: 'TECHCORE',
        name: 'Blue-Chip IT Services',
        exchange: 'NSE',
        monthlySipMajor: 4000,
        startPriceMajor: 1240,
        annualGrowthRate: 0.11,
        volatility: 0.065,
        dividendYieldAnnual: 0.022,
      },
      {
        assetType: 'gold',
        symbol: 'GOLDETF',
        name: 'Sovereign Gold ETF',
        exchange: 'NSE',
        monthlySipMajor: 2500,
        startPriceMajor: 2950,
        annualGrowthRate: 0.085,
        volatility: 0.03,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'ppf',
        symbol: 'PPFACCT',
        name: 'Public Provident Fund',
        exchange: 'MANUAL',
        monthlySipMajor: 5000,
        startPriceMajor: 1000,
        annualGrowthRate: 0.071,
        volatility: 0,
        dividendYieldAnnual: 0,
        fixedReturn: { annualRatePercent: 7.1, compoundingFrequency: 'yearly' },
      },
    ],
    watchlist: [
      { symbol: 'BANKETF', name: 'Banking Sector ETF', assetType: 'etf', exchange: 'NSE' },
      { symbol: 'MIDCAP150', name: 'Midcap 150 Index ETF', assetType: 'etf', exchange: 'NSE' },
      { symbol: 'SILVERBEES', name: 'Silver Commodity ETF', assetType: 'silver', exchange: 'NSE' },
    ],
    rentProvider: 'Greenwood Residency',
    electricProvider: 'City Power Distribution',
    internetProvider: 'FiberNet Broadband',
    insuranceProvider: 'Shield Health & Term',
    merchants: {
      groceries: [
        'Fresh Basket Market',
        'Daily Essentials Store',
        'Neighborhood Grocers',
        'Organic Harvest',
      ],
      dining: ['Spice Courtyard', 'Corner Cafe', 'Harbor Bistro', 'Urban Kitchen'],
      transport: ['Metro Transit', 'City Ride Cab', 'Highway Fuel Station', 'Express Rail'],
      shopping: ['Central Apparel', 'Homeware Mart', 'Tech Outlet', 'Everyday Goods'],
      health: ['Wellness Pharmacy', 'City Care Clinic', 'Diagnostic Lab', 'Dental Studio'],
      entertainment: ['Multiplex Cinemas', 'Music Streaming', 'Video Streaming', 'Bookstore'],
      travel: ['Domestic Airways', 'Hillview Resort', 'Coastal Inn', 'Intercity Express'],
      personalCare: ['Grooming Studio', 'Active Fitness Club', 'Optical Care'],
      gifts: ['Community Relief Fund', 'Festive Gift Shop', 'Family Celebration'],
    },
  },
  {
    name: 'Priya Nair',
    email: 'priya.nair@yopmail.com',
    currency: 'INR',
    numberFormat: 'indian',
    dateFormat: 'DD MMM YYYY',
    timezone: 'Asia/Kolkata',
    language: 'en-IN',
    workspaceName: 'Priya Nair Personal',
    seedKey: 2029,
    bankLabel: 'Primary Checking Bank',
    savingsLabel: 'High-Yield Reserve Account',
    cardLabel: 'Lifestyle Credit Card',
    walletLabel: 'Transit & Pay Wallet',
    cardCreditLimitMajor: 220000,
    startMonthlySalaryMajor: 68000,
    annualSalaryGrowth: 0.1,
    bonusMonth: 11,
    bonusMultiplier: 1.15,
    sideIncomeMonthlyAvgMajor: 9500,
    startRentMajor: 16500,
    annualRentGrowth: 0.05,
    startGroceriesMajor: 7800,
    startDiningMajor: 4900,
    startUtilitiesMajor: 2500,
    startInternetMajor: 1200,
    startTransportMajor: 3900,
    startShoppingMajor: 5400,
    startHealthMajor: 1500,
    startInsuranceMonthlyMajor: 1950,
    startEntertainmentMajor: 1600,
    annualTravelBudgetMajor: 58000,
    savingsTransferRatio: 0.16,
    openingBankMajor: 118000,
    openingSavingsMajor: 185000,
    openingCashMajor: 9500,
    openingWalletMajor: 4500,
    propertyName: 'Ancestral Land Share',
    propertyPurchaseMajor: 1800000,
    propertyMonthsAgo: 88,
    propertyAppreciationRate: 5.5,
    vehicleName: 'Hatchback Car',
    vehiclePurchaseMajor: 760000,
    vehicleMonthsAgo: 38,
    goldPhysicalGrams: 85,
    goldUnitPurchaseMajor: 3950,
    activeLoan: {
      lender: 'Horizon Auto Bank',
      label: 'Car Loan',
      type: 'car_loan',
      principalMajor: 560000,
      annualRatePercent: 8.9,
      totalMonths: 60,
      startedMonthsAgo: 38,
    },
    friendlyLoan: {
      counterparty: 'Meera Iyer',
      direction: 'lent',
      principalMajor: 25000,
      monthsAgo: 5,
      paidRatio: 0.4,
      note: 'Workshop equipment deposit split',
    },
    closedLoan: {
      lender: 'Campus Education Trust',
      principalMajor: 420000,
      annualRatePercent: 8.5,
      startedMonthsAgo: 120,
      totalMonths: 60,
      note: 'Postgraduate education loan fully repaid',
    },
    salaryTitle: 'Monthly Payroll Salary',
    bonusTitle: 'Year-End Performance Bonus',
    sideIncomeTitle: 'Design Workshop Stipend',
    sideIncomeCategory: 'freelance',
    holdings: [
      {
        assetType: 'mutual_fund',
        symbol: 'LARGECAPGR',
        name: 'Large-Cap Equity Fund',
        exchange: 'AMFI',
        monthlySipMajor: 7500,
        startPriceMajor: 95,
        annualGrowthRate: 0.118,
        volatility: 0.048,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'etf',
        symbol: 'NEXT50ETF',
        name: 'Next-50 Growth ETF',
        exchange: 'NSE',
        monthlySipMajor: 4500,
        startPriceMajor: 245,
        annualGrowthRate: 0.128,
        volatility: 0.058,
        dividendYieldAnnual: 0.008,
      },
      {
        assetType: 'stock',
        symbol: 'CONSUMERCO',
        name: 'Consumer Staples Leader',
        exchange: 'NSE',
        monthlySipMajor: 3000,
        startPriceMajor: 1080,
        annualGrowthRate: 0.1,
        volatility: 0.04,
        dividendYieldAnnual: 0.018,
      },
      {
        assetType: 'fd',
        symbol: 'TERMDEP01',
        name: 'Ladder Fixed Deposit',
        exchange: 'MANUAL',
        monthlySipMajor: 3500,
        startPriceMajor: 1000,
        annualGrowthRate: 0.068,
        volatility: 0,
        dividendYieldAnnual: 0,
        fixedReturn: { annualRatePercent: 6.8, compoundingFrequency: 'quarterly' },
      },
    ],
    watchlist: [
      { symbol: 'HEALTHETF', name: 'Healthcare Index ETF', assetType: 'etf', exchange: 'NSE' },
      { symbol: 'GOLDETF', name: 'Sovereign Gold ETF', assetType: 'gold', exchange: 'NSE' },
    ],
    rentProvider: 'Palm Grove Apartments',
    electricProvider: 'State Electricity Board',
    internetProvider: 'Metro Fiber Link',
    insuranceProvider: 'CarePlus Insurance',
    merchants: {
      groceries: ['Greenleaf Supermarket', 'Corner Provisions', 'Farm Fresh Hub', 'Pantry Express'],
      dining: ['Artisan Bakery', 'Coastal Kitchen', 'Tea Room Cafe', 'Bistro Square'],
      transport: ['City Metro', 'Local Cab Service', 'Fuel Point', 'Suburban Rail'],
      shopping: ['Studio Apparel', 'Design Goods Store', 'Home Decor Hub', 'Stationery House'],
      health: ['City Pharmacy', 'Care Clinic', 'Health Lab', 'Vision Center'],
      entertainment: ['Independent Cinema', 'Streaming Suite', 'Art Gallery Pass', 'Music App'],
      travel: ['Regional Airways', 'Backwater Homestay', 'Mountain Lodge', 'Express Bus'],
      personalCare: ['Wellness Spa', 'Yoga Studio', 'Hair & Care Salon'],
      gifts: ['Animal Welfare Fund', 'Gift Boutique', 'Festival Shopping'],
    },
  },
  {
    name: 'Arjun Kapoor',
    email: 'arjun.kapoor@yopmail.com',
    currency: 'USD',
    numberFormat: 'international',
    dateFormat: 'MM/DD/YYYY',
    timezone: 'America/New_York',
    language: 'en-US',
    workspaceName: 'Arjun Kapoor Household',
    seedKey: 3041,
    bankLabel: 'Main Checking Account',
    savingsLabel: 'High-Yield Savings',
    cardLabel: 'Cashback Credit Card',
    walletLabel: 'Digital Cash Wallet',
    cardCreditLimitMajor: 18000,
    startMonthlySalaryMajor: 5800,
    annualSalaryGrowth: 0.055,
    bonusMonth: 11,
    bonusMultiplier: 0.9,
    sideIncomeMonthlyAvgMajor: 450,
    startRentMajor: 1750,
    annualRentGrowth: 0.038,
    startGroceriesMajor: 520,
    startDiningMajor: 310,
    startUtilitiesMajor: 195,
    startInternetMajor: 95,
    startTransportMajor: 260,
    startShoppingMajor: 290,
    startHealthMajor: 140,
    startInsuranceMonthlyMajor: 210,
    startEntertainmentMajor: 95,
    annualTravelBudgetMajor: 4200,
    savingsTransferRatio: 0.12,
    openingBankMajor: 11500,
    openingSavingsMajor: 24000,
    openingCashMajor: 650,
    openingWalletMajor: 400,
    propertyName: 'Suburban Townhome',
    propertyPurchaseMajor: 340000,
    propertyMonthsAgo: 72,
    propertyAppreciationRate: 4.2,
    vehicleName: 'Midsize SUV',
    vehiclePurchaseMajor: 29000,
    vehicleMonthsAgo: 42,
    goldPhysicalGrams: 12,
    goldUnitPurchaseMajor: 58,
    activeLoan: {
      lender: 'First Regional Mortgage',
      label: 'Mortgage Loan',
      type: 'home_loan',
      principalMajor: 272000,
      annualRatePercent: 5.25,
      totalMonths: 360,
      startedMonthsAgo: 72,
    },
    friendlyLoan: {
      counterparty: 'Daniel Brooks',
      direction: 'borrowed',
      principalMajor: 1500,
      monthsAgo: 4,
      paidRatio: 0.5,
      note: 'Shared cabin reservation balance',
    },
    closedLoan: {
      lender: 'Summit Credit Union',
      principalMajor: 18500,
      annualRatePercent: 4.9,
      startedMonthsAgo: 112,
      totalMonths: 48,
      note: 'Prior auto loan paid in full',
    },
    salaryTitle: 'Monthly Payroll Deposit',
    bonusTitle: 'Annual Performance Bonus',
    sideIncomeTitle: 'Advisory Project Income',
    sideIncomeCategory: 'business',
    holdings: [
      {
        assetType: 'etf',
        symbol: 'SP500IDX',
        name: 'S&P 500 Index ETF',
        exchange: 'NYSE',
        monthlySipMajor: 550,
        startPriceMajor: 218,
        annualGrowthRate: 0.102,
        volatility: 0.045,
        dividendYieldAnnual: 0.015,
      },
      {
        assetType: 'etf',
        symbol: 'TOTALINTL',
        name: 'Total International ETF',
        exchange: 'NASDAQ',
        monthlySipMajor: 220,
        startPriceMajor: 49,
        annualGrowthRate: 0.072,
        volatility: 0.042,
        dividendYieldAnnual: 0.025,
      },
      {
        assetType: 'bond',
        symbol: 'TREASBOND',
        name: 'US Aggregate Bond ETF',
        exchange: 'NYSE',
        monthlySipMajor: 180,
        startPriceMajor: 108,
        annualGrowthRate: 0.036,
        volatility: 0.012,
        dividendYieldAnnual: 0.032,
        fixedReturn: { annualRatePercent: 4.1, compoundingFrequency: 'quarterly' },
      },
      {
        assetType: 'stock',
        symbol: 'TECHINDEX',
        name: 'Global Software Equity',
        exchange: 'NASDAQ',
        monthlySipMajor: 200,
        startPriceMajor: 64,
        annualGrowthRate: 0.125,
        volatility: 0.068,
        dividendYieldAnnual: 0.008,
      },
    ],
    watchlist: [
      { symbol: 'REITETF', name: 'Real Estate Index ETF', assetType: 'etf', exchange: 'NYSE' },
      { symbol: 'GLD', name: 'Gold Bullion Trust ETF', assetType: 'gold', exchange: 'NYSE' },
    ],
    rentProvider: 'Oakridge Property HOA',
    electricProvider: 'Atlantic Power & Gas',
    internetProvider: 'Metro Broadband Co.',
    insuranceProvider: 'Harbor Mutual Insurance',
    merchants: {
      groceries: ['Valley Fresh Market', 'Neighborhood Grocer', 'Green Market Co.', 'Corner Deli'],
      dining: ['Main Street Diner', 'Harbor Grill', 'Roast Coffeehouse', 'Corner Trattoria'],
      transport: ['Regional Transit', 'Metro Ride', 'Parkway Fuel', 'Airport Shuttle'],
      shopping: ['City Department Store', 'Home Goods Co.', 'Electronics Hub', 'Apparel Outlet'],
      health: ['Corner Pharmacy', 'Health Clinic', 'Care Diagnostics', 'Family Dental'],
      entertainment: ['City Theater', 'Streaming Bundle', 'Audio Pass', 'Bookshop'],
      travel: ['National Airlines', 'Lakefront Hotel', 'Mountain Inn', 'Rail Pass'],
      personalCare: ['Neighborhood Salon', 'Fitness Center', 'Optometry Care'],
      gifts: ['Local Community Charity', 'Gift Shop', 'Family Occasion'],
    },
  },
  {
    name: 'Neha Sharma',
    email: 'neha.sharma@yopmail.com',
    currency: 'INR',
    numberFormat: 'indian',
    dateFormat: 'DD MMM YYYY',
    timezone: 'Asia/Kolkata',
    language: 'en-IN',
    workspaceName: 'Neha Sharma Consulting',
    seedKey: 4073,
    bankLabel: 'Business Operating Account',
    savingsLabel: 'Tax & Reserve Savings',
    cardLabel: 'Business Rewards Card',
    walletLabel: 'Petty Cash Wallet',
    cardCreditLimitMajor: 400000,
    startMonthlySalaryMajor: 95000,
    annualSalaryGrowth: 0.105,
    bonusMonth: 2,
    bonusMultiplier: 1.5,
    sideIncomeMonthlyAvgMajor: 22000,
    startRentMajor: 24000,
    annualRentGrowth: 0.055,
    startGroceriesMajor: 10500,
    startDiningMajor: 6800,
    startUtilitiesMajor: 4200,
    startInternetMajor: 1800,
    startTransportMajor: 5500,
    startShoppingMajor: 6900,
    startHealthMajor: 2200,
    startInsuranceMonthlyMajor: 3100,
    startEntertainmentMajor: 1950,
    annualTravelBudgetMajor: 82000,
    savingsTransferRatio: 0.18,
    openingBankMajor: 210000,
    openingSavingsMajor: 360000,
    openingCashMajor: 18000,
    openingWalletMajor: 9000,
    propertyName: 'Studio Office Unit',
    propertyPurchaseMajor: 3600000,
    propertyMonthsAgo: 54,
    propertyAppreciationRate: 7.2,
    vehicleName: 'Hybrid Crossover',
    vehiclePurchaseMajor: 1480000,
    vehicleMonthsAgo: 32,
    goldPhysicalGrams: 110,
    goldUnitPurchaseMajor: 4050,
    activeLoan: {
      lender: 'Commercial Property Bank',
      label: 'Property Loan',
      type: 'home_loan',
      principalMajor: 2450000,
      annualRatePercent: 8.75,
      totalMonths: 144,
      startedMonthsAgo: 54,
    },
    friendlyLoan: {
      counterparty: 'Vikram Joshi',
      direction: 'lent',
      principalMajor: 60000,
      monthsAgo: 9,
      paidRatio: 0.5,
      note: 'Bridge advance for vendor retainer',
    },
    closedLoan: {
      lender: 'Enterprise Finance Corp',
      principalMajor: 650000,
      annualRatePercent: 10.5,
      startedMonthsAgo: 104,
      totalMonths: 36,
      note: 'Working capital equipment loan closed',
    },
    salaryTitle: 'Monthly Retainer Payout',
    bonusTitle: 'Annual Project Completion Bonus',
    sideIncomeTitle: 'Rental & Advisory Income',
    sideIncomeCategory: 'rental',
    holdings: [
      {
        assetType: 'mutual_fund',
        symbol: 'NIFTY50IDX',
        name: 'Broad Market Index Fund',
        exchange: 'AMFI',
        monthlySipMajor: 12000,
        startPriceMajor: 112,
        annualGrowthRate: 0.115,
        volatility: 0.045,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'mutual_fund',
        symbol: 'MIDCAPGR',
        name: 'Mid-Cap Opportunities Fund',
        exchange: 'AMFI',
        monthlySipMajor: 8000,
        startPriceMajor: 62,
        annualGrowthRate: 0.135,
        volatility: 0.068,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'stock',
        symbol: 'FINBANK',
        name: 'Private Banking Equity',
        exchange: 'NSE',
        monthlySipMajor: 5500,
        startPriceMajor: 685,
        annualGrowthRate: 0.108,
        volatility: 0.058,
        dividendYieldAnnual: 0.014,
      },
      {
        assetType: 'nps',
        symbol: 'NPSTIER1',
        name: 'National Pension Tier-I',
        exchange: 'MANUAL',
        monthlySipMajor: 4500,
        startPriceMajor: 100,
        annualGrowthRate: 0.095,
        volatility: 0.015,
        dividendYieldAnnual: 0,
        fixedReturn: { annualRatePercent: 9.5, compoundingFrequency: 'yearly' },
      },
      {
        assetType: 'gold',
        symbol: 'GOLDETF',
        name: 'Sovereign Gold ETF',
        exchange: 'NSE',
        monthlySipMajor: 3500,
        startPriceMajor: 2950,
        annualGrowthRate: 0.085,
        volatility: 0.03,
        dividendYieldAnnual: 0,
      },
    ],
    watchlist: [
      { symbol: 'NIFTYBEES', name: 'Nifty 50 Exchange Fund', assetType: 'etf', exchange: 'NSE' },
      { symbol: 'LIQUIDETF', name: 'Treasury Liquid ETF', assetType: 'bond', exchange: 'NSE' },
    ],
    rentProvider: 'Skyline Business Park',
    electricProvider: 'Metro Power Utility',
    internetProvider: 'Enterprise Fiber Co.',
    insuranceProvider: 'SecureCover General',
    merchants: {
      groceries: ['Organic Market', 'Daily Grocers', 'Fresh Foods Hub', 'City Mart'],
      dining: ['Business Bistro', 'Terrace Cafe', 'Garden Restaurant', 'Coffee Roasters'],
      transport: ['City Cab', 'Fuel Station', 'Airport Express', 'Metro Card'],
      shopping: ['Office Supplies Co.', 'Lifestyle Store', 'Tech Retail', 'Apparel Boutique'],
      health: ['Prime Pharmacy', 'Wellness Clinic', 'Health Diagnostics', 'Physio Studio'],
      entertainment: ['Multiplex Cinema', 'Cloud Media', 'Music Subscription', 'Bookshop'],
      travel: ['National Airways', 'Conference Hotel', 'Beach Resort', 'Rail Express'],
      personalCare: ['Wellness Club', 'Salon Studio', 'Dental Care'],
      gifts: ['Education Nonprofit', 'Festive Gifts', 'Client Appreciation'],
    },
  },
  {
    name: 'Platform Admin',
    email: 'admin.finflow@yopmail.com',
    role: 'admin',
    currency: 'INR',
    numberFormat: 'indian',
    dateFormat: 'DD MMM YYYY',
    timezone: 'Asia/Kolkata',
    language: 'en-IN',
    workspaceName: 'Admin Personal Workspace',
    seedKey: 5099,
    bankLabel: 'Primary Operating Bank',
    savingsLabel: 'Reserve Savings Account',
    cardLabel: 'Executive Credit Card',
    walletLabel: 'Digital Payments Wallet',
    cardCreditLimitMajor: 350000,
    startMonthlySalaryMajor: 110000,
    annualSalaryGrowth: 0.085,
    bonusMonth: 2,
    bonusMultiplier: 1.25,
    sideIncomeMonthlyAvgMajor: 12000,
    startRentMajor: 22000,
    annualRentGrowth: 0.05,
    startGroceriesMajor: 10000,
    startDiningMajor: 5200,
    startUtilitiesMajor: 3400,
    startInternetMajor: 1500,
    startTransportMajor: 4600,
    startShoppingMajor: 5500,
    startHealthMajor: 2000,
    startInsuranceMonthlyMajor: 2800,
    startEntertainmentMajor: 1650,
    annualTravelBudgetMajor: 70000,
    savingsTransferRatio: 0.2,
    openingBankMajor: 185000,
    openingSavingsMajor: 310000,
    openingCashMajor: 15000,
    openingWalletMajor: 8000,
    propertyName: 'Primary Residence Apartment',
    propertyPurchaseMajor: 5200000,
    propertyMonthsAgo: 70,
    propertyAppreciationRate: 6.2,
    vehicleName: 'Executive Sedan',
    vehiclePurchaseMajor: 1250000,
    vehicleMonthsAgo: 40,
    goldPhysicalGrams: 75,
    goldUnitPurchaseMajor: 4000,
    activeLoan: {
      lender: 'National Housing Bank',
      label: 'Home Loan',
      type: 'home_loan',
      principalMajor: 3200000,
      annualRatePercent: 8.3,
      totalMonths: 180,
      startedMonthsAgo: 70,
    },
    friendlyLoan: {
      counterparty: 'Rohan Kulkarni',
      direction: 'lent',
      principalMajor: 30000,
      monthsAgo: 6,
      paidRatio: 0.5,
      note: 'Personal emergency advance',
    },
    closedLoan: {
      lender: 'Metro Vehicle Finance',
      principalMajor: 520000,
      annualRatePercent: 9.0,
      startedMonthsAgo: 110,
      totalMonths: 48,
      note: 'Prior vehicle loan repaid in full',
    },
    salaryTitle: 'Monthly Salary Credit',
    bonusTitle: 'Annual Performance Bonus',
    sideIncomeTitle: 'Advisory Retainer Fee',
    sideIncomeCategory: 'freelance',
    holdings: [
      {
        assetType: 'mutual_fund',
        symbol: 'NIFTY50IDX',
        name: 'Broad Market Index Fund',
        exchange: 'AMFI',
        monthlySipMajor: 10000,
        startPriceMajor: 112,
        annualGrowthRate: 0.115,
        volatility: 0.045,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'mutual_fund',
        symbol: 'FLEXICAPGR',
        name: 'Diversified Flexi-Cap Fund',
        exchange: 'AMFI',
        monthlySipMajor: 7500,
        startPriceMajor: 74,
        annualGrowthRate: 0.125,
        volatility: 0.055,
        dividendYieldAnnual: 0,
      },
      {
        assetType: 'stock',
        symbol: 'TECHCORE',
        name: 'Blue-Chip IT Services',
        exchange: 'NSE',
        monthlySipMajor: 5000,
        startPriceMajor: 1240,
        annualGrowthRate: 0.11,
        volatility: 0.065,
        dividendYieldAnnual: 0.022,
      },
      {
        assetType: 'ppf',
        symbol: 'PPFACCT',
        name: 'Public Provident Fund',
        exchange: 'MANUAL',
        monthlySipMajor: 6000,
        startPriceMajor: 1000,
        annualGrowthRate: 0.071,
        volatility: 0,
        dividendYieldAnnual: 0,
        fixedReturn: { annualRatePercent: 7.1, compoundingFrequency: 'yearly' },
      },
    ],
    watchlist: [
      { symbol: 'BANKETF', name: 'Banking Sector ETF', assetType: 'etf', exchange: 'NSE' },
      { symbol: 'GOLDETF', name: 'Sovereign Gold ETF', assetType: 'gold', exchange: 'NSE' },
    ],
    rentProvider: 'Central Park Residency',
    electricProvider: 'City Power Utility',
    internetProvider: 'FiberNet Broadband',
    insuranceProvider: 'Shield Health & Term',
    merchants: {
      groceries: ['Fresh Market', 'Daily Essentials', 'Neighborhood Grocers', 'Green Basket'],
      dining: ['City Bistro', 'Corner Cafe', 'Courtyard Kitchen', 'Harbor Grill'],
      transport: ['Metro Transit', 'City Cab', 'Highway Fuel', 'Rail Express'],
      shopping: ['Central Retail', 'Home Goods Store', 'Tech Outlet', 'Everyday Mart'],
      health: ['Wellness Pharmacy', 'Care Clinic', 'Diagnostics Lab', 'Dental Care'],
      entertainment: ['Multiplex Cinema', 'Streaming Suite', 'Audio Pass', 'Bookshop'],
      travel: ['Domestic Airways', 'City Hotel', 'Mountain Resort', 'Intercity Rail'],
      personalCare: ['Fitness Club', 'Grooming Studio', 'Optical Care'],
      gifts: ['Community Fund', 'Festive Gifts', 'Family Celebration'],
    },
  },
];

// ---------------------------------------------------------------------------
// Deterministic PRNG & Date Utilities
// ---------------------------------------------------------------------------

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBetween(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

function pickOne<T>(rng: () => number, items: readonly T[]): T {
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  const value = items[idx];
  if (value === undefined) {
    throw new Error('Attempted to pick from an empty array');
  }
  return value;
}

function toMinor(major: number): number {
  return Math.max(1, Math.round(major * MAJOR_TO_MINOR));
}

function toMonthKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function toDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clampDate(year: number, monthIndex: number, day: number, now: Date): Date {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(day, lastDay));
  const candidate = new Date(Date.UTC(year, monthIndex, safeDay, 10, 0, 0));
  if (candidate.getTime() > now.getTime()) {
    return new Date(now.getTime() - 60_000);
  }
  return candidate;
}

function addMonthsUtc(date: Date, months: number): Date {
  const targetYear = date.getUTCFullYear();
  const targetMonth = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, day, 10, 0, 0));
}

function calculateEmiMajor(
  principalMajor: number,
  annualRatePercent: number,
  totalMonths: number,
): number {
  const monthlyRate = annualRatePercent / 12 / 100;
  if (monthlyRate <= 0) return principalMajor / totalMonths;
  const factor = Math.pow(1 + monthlyRate, totalMonths);
  return (principalMajor * monthlyRate * factor) / (factor - 1);
}

function remainingLoanBalanceMajor(
  principalMajor: number,
  annualRatePercent: number,
  totalMonths: number,
  paidMonths: number,
): number {
  if (paidMonths >= totalMonths) return 0;
  if (paidMonths <= 0) return principalMajor;
  const monthlyRate = annualRatePercent / 12 / 100;
  if (monthlyRate <= 0) {
    return Math.max(0, principalMajor * (1 - paidMonths / totalMonths));
  }
  const factorTotal = Math.pow(1 + monthlyRate, totalMonths);
  const factorPaid = Math.pow(1 + monthlyRate, paidMonths);
  return Math.max(0, principalMajor * ((factorTotal - factorPaid) / (factorTotal - 1)));
}

function getMonthSlots(now: Date, count: number): { year: number; month: number; start: Date }[] {
  const slots: { year: number; month: number; start: Date }[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1, 0, 0, 0));
    slots.push({ year: d.getUTCFullYear(), month: d.getUTCMonth(), start: d });
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Cleanup (only invoked for --force on the target @yopmail.com user)
// ---------------------------------------------------------------------------

async function purgeUserData(userId: string): Promise<void> {
  await Promise.all([
    AuthTokenModel.deleteMany({ userId }),
    LoginHistoryModel.deleteMany({ userId }),
    UserSettingsModel.deleteMany({ userId }),
    WorkspaceMemberModel.deleteMany({ userId }, { skipWorkspaceScope: true }),
    WorkspaceModel.deleteMany({ ownerId: userId }, { skipWorkspaceScope: true }),
    CategoryModel.deleteMany({ userId }),
    TagModel.deleteMany({ userId }),
    AccountModel.deleteMany({ userId }),
    TransferModel.deleteMany({ userId }),
    IncomeModel.deleteMany({ userId }),
    ExpenseModel.deleteMany({ userId }),
    BudgetModel.deleteMany({ userId }),
    BillModel.deleteMany({ userId }),
    BillPaymentModel.deleteMany({ userId }),
    LoanModel.deleteMany({ userId }),
    LoanPaymentModel.deleteMany({ userId }),
    LoanNotificationModel.deleteMany({ userId }),
    HoldingModel.deleteMany({ userId }),
    InvestmentTransactionModel.deleteMany({ userId }),
    WatchlistModel.deleteMany({ userId }),
    AssetModel.deleteMany({ userId }),
    LiabilityModel.deleteMany({ userId }),
    NetWorthSnapshotModel.deleteMany({ userId }),
    GoalModel.deleteMany({ userId }),
    InsightModel.deleteMany({ userId }),
    UserModel.deleteOne({ _id: new Types.ObjectId(userId) }),
  ]);
}

// ---------------------------------------------------------------------------
// Seeding Routine for a Single User
// ---------------------------------------------------------------------------

interface SeedSummaryRow {
  email: string;
  role: 'user' | 'admin';
  currency: string;
  status: 'seeded' | 'skipped';
  dateSpan: string;
  incomes: number;
  expenses: number;
  transfers: number;
  investments: number;
  snapshots: number;
}

async function seedSingleUser(
  profile: SeedUserProfile,
  passwordHash: string,
  now: Date,
  seenSnapshotSymbols: Set<string>,
): Promise<SeedSummaryRow> {
  const normalizedEmail = profile.email.toLowerCase().trim();
  if (!normalizedEmail.endsWith('@yopmail.com')) {
    throw new Error(`Refusing to seed non-@yopmail.com address: ${normalizedEmail}`);
  }

  const existing = await UserModel.findOne({ email: normalizedEmail }).lean().exec();
  if (existing && !FORCE_RESEED) {
    return {
      email: normalizedEmail,
      role: profile.role ?? 'user',
      currency: profile.currency,
      status: 'skipped',
      dateSpan: 'existing',
      incomes: 0,
      expenses: 0,
      transfers: 0,
      investments: 0,
      snapshots: 0,
    };
  }

  if (existing && FORCE_RESEED) {
    await purgeUserData(String(existing._id));
    console.log(`Purged existing data for ${normalizedEmail} (--force).`);
  }

  const rng = createRng(profile.seedKey);
  const monthSlots = getMonthSlots(now, TOTAL_MONTHS);
  const firstSlot = monthSlots[0];
  const lastSlot = monthSlots[monthSlots.length - 1];
  if (!firstSlot || !lastSlot) {
    throw new Error('Failed to generate month slots');
  }
  const accountCreatedAt = new Date(Date.UTC(firstSlot.year, firstSlot.month, 1, 8, 0, 0));
  const dateSpan = `${toMonthKey(firstSlot.start)} -> ${toMonthKey(lastSlot.start)} (${TOTAL_MONTHS} months)`;

  // 1. User (omit googleId so sparse unique index never collides across multiple email users)
  const userObjectId = new Types.ObjectId();
  const userId = userObjectId.toHexString();
  await UserModel.collection.insertOne({
    _id: userObjectId,
    name: profile.name,
    email: normalizedEmail,
    passwordHash,
    emailVerified: accountCreatedAt,
    avatar: null,
    avatarMediaId: null,
    role: profile.role ?? 'user',
    currency: profile.currency,
    timezone: profile.timezone,
    locale: profile.language,
    theme: 'dark',
    preferences: {
      compactAmounts: false,
      emailAlerts: true,
      weeklyDigest: true,
      aiEnabled: true,
    },
    onboarding: {
      step: 8,
      completedSteps: [1, 2, 3, 4, 5, 6, 7, 8],
      completedAt: new Date(accountCreatedAt.getTime() + 86_400_000),
      skippedAt: null,
      budgetStyle: '50_30_20',
      monthlyIncomeMinor: toMinor(profile.startMonthlySalaryMajor),
      tourCompletedAt: new Date(accountCreatedAt.getTime() + 86_400_000),
      tourDismissedAt: null,
      checklistDismissedAt: new Date(accountCreatedAt.getTime() + 172_800_000),
    },
    failedLoginAttempts: 0,
    lockoutUntil: null,
    tokenVersion: 0,
    disabledAt: null,
    disabledReason: null,
    supportAccessExpiresAt: null,
    deletedAt: null,
    createdAt: accountCreatedAt,
    updatedAt: now,
  });

  // 2. Workspace + Owner Membership + UserSettings
  const workspaceObjectId = new Types.ObjectId();
  const workspaceId = workspaceObjectId.toHexString();
  await WorkspaceModel.create({
    _id: workspaceObjectId,
    name: profile.workspaceName,
    ownerId: userId,
    userId,
    baseCurrency: profile.currency,
    timezone: profile.timezone,
    monthStartDay: 1,
    weekStartsOn: 'monday',
    financialYearStartMonth: profile.currency === 'INR' ? 4 : 1,
    createdBy: userId,
    updatedBy: userId,
    deletedAt: null,
    version: 1,
  });

  await WorkspaceMemberModel.create({
    workspaceId,
    userId,
    role: 'owner',
    status: 'active',
    invitedBy: null,
    createdBy: userId,
    updatedBy: userId,
    deletedAt: null,
    version: 1,
  });

  // 3. Categories & Tags
  const categoryIdMap = new Map<string, string>();
  const categoryDocs = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((cat) => {
    const _id = new Types.ObjectId();
    categoryIdMap.set(`${cat.type}:${cat.id}`, _id.toHexString());
    return {
      _id,
      userId,
      name: cat.name,
      normalizedName: cat.name.toLowerCase(),
      type: cat.type === 'income' ? 'income' : 'expense',
      icon: cat.icon,
      color: cat.tone,
      parentId: null,
      budget: null,
      isDefault: true,
      isArchived: false,
      sortOrder: cat.sortOrder,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    };
  });
  await CategoryModel.insertMany(categoryDocs, { ordered: false });

  const getExpenseCat = (key: string): string => {
    const id = categoryIdMap.get(`expense:${key}`);
    if (!id) throw new Error(`Missing expense category: ${key}`);
    return id;
  };
  const getIncomeCat = (key: string): string => {
    const id = categoryIdMap.get(`income:${key}`);
    if (!id) throw new Error(`Missing income category: ${key}`);
    return id;
  };

  const tagNames = ['essential', 'recurring', 'family', 'work', 'travel', 'annual', 'tax-saving'];
  const tagDocs = tagNames.map((name, idx) => ({
    userId,
    name,
    normalizedName: name,
    color: CATEGORY_COLOR_KEYS[idx % CATEGORY_COLOR_KEYS.length] ?? 'sky',
    deletedAt: null,
    createdAt: accountCreatedAt,
    updatedAt: now,
  }));
  await TagModel.insertMany(tagDocs, { ordered: false });

  // 4. Accounts
  const bankId = new Types.ObjectId();
  const savingsId = new Types.ObjectId();
  const cashId = new Types.ObjectId();
  const walletId = new Types.ObjectId();
  const cardId = new Types.ObjectId();

  const bankIdStr = bankId.toHexString();
  const savingsIdStr = savingsId.toHexString();
  const cashIdStr = cashId.toHexString();
  const walletIdStr = walletId.toHexString();
  const cardIdStr = cardId.toHexString();

  const accountDeltas = new Map<string, number>([
    [bankIdStr, 0],
    [savingsIdStr, 0],
    [cashIdStr, 0],
    [walletIdStr, 0],
    [cardIdStr, 0],
  ]);
  const addDelta = (accountId: string, deltaMinor: number): void => {
    accountDeltas.set(accountId, (accountDeltas.get(accountId) ?? 0) + deltaMinor);
  };

  await UserSettingsModel.create({
    userId,
    phone: null,
    preferences: {
      currency: profile.currency,
      numberFormat: profile.numberFormat,
      dateFormat: profile.dateFormat,
      firstDayOfWeek: 'monday',
      monthStartDay: 1,
      timezone: profile.timezone,
      language: profile.language,
      defaultAccountId: bankIdStr,
    },
    appearance: {
      theme: 'dark',
      accentColor: 'sky',
      reducedMotion: 'system',
      density: 'comfortable',
    },
    lists: {
      paymentMethods: DEFAULT_PAYMENT_METHOD_ITEMS.map((item) => ({ ...item })),
    },
    deletedAt: null,
  });

  // 5. Generate 10.5 years of Incomes, Expenses, Transfers, and Monthly Net Worth Inputs
  const incomeDocs: Array<Record<string, unknown>> = [];
  const expenseDocs: Array<Record<string, unknown>> = [];
  const transferDocs: Array<Record<string, unknown>> = [];

  const monthlyCashflow = new Map<string, { income: number; expense: number; savings: number }>();

  // Track cumulative balances at each month boundary for NetWorthSnapshot
  let runningBankMinor = toMinor(profile.openingBankMajor);
  let runningSavingsMinor = toMinor(profile.openingSavingsMajor);
  let runningCashMinor = toMinor(profile.openingCashMajor);
  let runningWalletMinor = toMinor(profile.openingWalletMajor);
  let runningCardMinor = 0;

  // Prepare investments state across all months
  const holdingIds = profile.holdings.map(() => new Types.ObjectId());
  const holdingUnitPrice = profile.holdings.map((h) => h.startPriceMajor);
  const holdingQty = profile.holdings.map(() => 0);
  const holdingCostMinor = profile.holdings.map(() => 0);
  const investmentTxDocs: Array<Record<string, unknown>> = [];
  const snapshotDocsToInsert: Array<Record<string, unknown>> = [];

  const snapshotHistoryPoints: Array<{
    monthKey: string;
    snapshotDate: Date;
    accountsMinor: number;
    creditCardDebtMinor: number;
    investmentsMinor: number;
    assetsMinor: number;
    liabilitiesMinor: number;
    borrowedLoansMinor: number;
    assetBreakdown: { type: string; valueMinor: number }[];
  }> = [];

  const activeLoanStartIndex = TOTAL_MONTHS - 1 - profile.activeLoan.startedMonthsAgo;
  const activeLoanEmiMajor = calculateEmiMajor(
    profile.activeLoan.principalMajor,
    profile.activeLoan.annualRatePercent,
    profile.activeLoan.totalMonths,
  );
  const closedLoanStartIndex = TOTAL_MONTHS - 1 - profile.closedLoan.startedMonthsAgo;
  const closedLoanEmiMajor = calculateEmiMajor(
    profile.closedLoan.principalMajor,
    profile.closedLoan.annualRatePercent,
    profile.closedLoan.totalMonths,
  );

  for (let mIdx = 0; mIdx < monthSlots.length; mIdx += 1) {
    const slot = monthSlots[mIdx];
    if (!slot) continue;
    const { year, month } = slot;
    const monthKey = toMonthKey(slot.start);
    const yearsElapsed = mIdx / 12;
    const inflationFactor = Math.pow(1.045, yearsElapsed);

    // Subtle career progression salary
    const baseSalaryMajor =
      profile.startMonthlySalaryMajor *
      Math.pow(1 + profile.annualSalaryGrowth, Math.floor(yearsElapsed));
    const salaryMinor = toMinor(baseSalaryMajor * randomBetween(rng, 0.99, 1.015));

    const salaryDate = clampDate(year, month, 1, now);
    incomeDocs.push({
      userId,
      accountId: bankIdStr,
      categoryId: getIncomeCat('salary'),
      amount: salaryMinor,
      currency: profile.currency,
      date: salaryDate,
      title: profile.salaryTitle,
      notes: `${monthKey} regular payroll credit`,
      tags: ['recurring'],
      attachments: [],
      isRecurring: mIdx === 0,
      recurrenceRule: null,
      recurrenceParentId: null,
      recurrenceOccurrenceKey: null,
      status: 'received',
      isDemo: false,
      deletedAt: null,
      createdAt: salaryDate,
      updatedAt: salaryDate,
    });
    addDelta(bankIdStr, salaryMinor);
    runningBankMinor += salaryMinor;
    let monthIncomeMinor = salaryMinor;

    // Annual performance bonus
    if (month === profile.bonusMonth) {
      const bonusMinor = toMinor(
        baseSalaryMajor * profile.bonusMultiplier * randomBetween(rng, 0.9, 1.15),
      );
      const bonusDate = clampDate(year, month, 20, now);
      incomeDocs.push({
        userId,
        accountId: bankIdStr,
        categoryId: getIncomeCat('salary'),
        amount: bonusMinor,
        currency: profile.currency,
        date: bonusDate,
        title: profile.bonusTitle,
        notes: `FY ${year} performance bonus`,
        tags: ['annual'],
        attachments: [],
        isRecurring: false,
        recurrenceRule: null,
        recurrenceParentId: null,
        recurrenceOccurrenceKey: null,
        status: 'received',
        isDemo: false,
        deletedAt: null,
        createdAt: bonusDate,
        updatedAt: bonusDate,
      });
      addDelta(bankIdStr, bonusMinor);
      runningBankMinor += bonusMinor;
      monthIncomeMinor += bonusMinor;
    }

    // Periodic consulting / rental side income (~55% of months)
    if (rng() < 0.55) {
      const sideMinor = toMinor(
        profile.sideIncomeMonthlyAvgMajor *
          Math.pow(1.06, yearsElapsed) *
          randomBetween(rng, 0.65, 1.45),
      );
      const sideDate = clampDate(year, month, Math.floor(randomBetween(rng, 11, 24)), now);
      incomeDocs.push({
        userId,
        accountId: bankIdStr,
        categoryId: getIncomeCat(profile.sideIncomeCategory),
        amount: sideMinor,
        currency: profile.currency,
        date: sideDate,
        title: profile.sideIncomeTitle,
        notes: `Client settlement for ${monthKey}`,
        tags: ['work'],
        attachments: [],
        isRecurring: false,
        recurrenceRule: null,
        recurrenceParentId: null,
        recurrenceOccurrenceKey: null,
        status: 'received',
        isDemo: false,
        deletedAt: null,
        createdAt: sideDate,
        updatedAt: sideDate,
      });
      addDelta(bankIdStr, sideMinor);
      runningBankMinor += sideMinor;
      monthIncomeMinor += sideMinor;
    }

    // Quarterly savings bank interest
    if (month % 3 === 2) {
      const interestMajor = Math.max(10, (runningSavingsMinor / MAJOR_TO_MINOR) * (0.045 / 4));
      const interestMinor = toMinor(interestMajor);
      const interestDate = clampDate(year, month, 27, now);
      incomeDocs.push({
        userId,
        accountId: savingsIdStr,
        categoryId: getIncomeCat('interest'),
        amount: interestMinor,
        currency: profile.currency,
        date: interestDate,
        title: 'Savings Interest Credit',
        notes: `Quarterly interest for ${monthKey}`,
        tags: ['recurring'],
        attachments: [],
        isRecurring: false,
        recurrenceRule: null,
        recurrenceParentId: null,
        recurrenceOccurrenceKey: null,
        status: 'received',
        isDemo: false,
        deletedAt: null,
        createdAt: interestDate,
        updatedAt: interestDate,
      });
      addDelta(savingsIdStr, interestMinor);
      runningSavingsMinor += interestMinor;
      monthIncomeMinor += interestMinor;
    }

    // Helper to record an expense
    let monthExpenseMinor = 0;
    let monthCardSpendMinor = 0;
    const recordExpense = (opts: {
      accountId: string;
      categoryKey: string;
      amountMinor: number;
      day: number;
      merchant: string;
      notes: string;
      paymentMethod: PaymentMethod;
      tags: string[];
    }): void => {
      const date = clampDate(year, month, opts.day, now);
      expenseDocs.push({
        userId,
        accountId: opts.accountId,
        categoryId: getExpenseCat(opts.categoryKey),
        subCategoryId: null,
        amount: opts.amountMinor,
        currency: profile.currency,
        date,
        merchant: opts.merchant,
        normalizedMerchant: opts.merchant.toLowerCase(),
        notes: opts.notes,
        tags: opts.tags,
        paymentMethod: opts.paymentMethod,
        attachments: [],
        isRecurring: false,
        recurrenceRule: null,
        recurrenceParentId: null,
        recurrenceOccurrenceKey: null,
        isSplit: false,
        groupExpenseId: null,
        isDemo: false,
        deletedAt: null,
        createdAt: date,
        updatedAt: date,
      });
      addDelta(opts.accountId, -opts.amountMinor);
      monthExpenseMinor += opts.amountMinor;
      if (opts.accountId === bankIdStr) runningBankMinor -= opts.amountMinor;
      if (opts.accountId === savingsIdStr) runningSavingsMinor -= opts.amountMinor;
      if (opts.accountId === cashIdStr) runningCashMinor -= opts.amountMinor;
      if (opts.accountId === walletIdStr) runningWalletMinor -= opts.amountMinor;
      if (opts.accountId === cardIdStr) {
        runningCardMinor -= opts.amountMinor;
        monthCardSpendMinor += opts.amountMinor;
      }
    };

    // Rent or Active Housing EMI
    if (mIdx < activeLoanStartIndex) {
      const rentMinor = toMinor(
        profile.startRentMajor * Math.pow(1 + profile.annualRentGrowth, Math.floor(yearsElapsed)),
      );
      recordExpense({
        accountId: bankIdStr,
        categoryKey: 'rent',
        amountMinor: rentMinor,
        day: 3,
        merchant: profile.rentProvider,
        notes: `Monthly rent for ${monthKey}`,
        paymentMethod: 'netbanking',
        tags: ['essential', 'recurring'],
      });
    } else if (
      mIdx >= activeLoanStartIndex &&
      mIdx < activeLoanStartIndex + profile.activeLoan.totalMonths
    ) {
      // Property maintenance + EMI
      const emiMinor = toMinor(activeLoanEmiMajor);
      recordExpense({
        accountId: bankIdStr,
        categoryKey: 'emi-loans',
        amountMinor: emiMinor,
        day: 5,
        merchant: profile.activeLoan.lender,
        notes: `${profile.activeLoan.label} installment (${monthKey})`,
        paymentMethod: 'netbanking',
        tags: ['essential', 'recurring'],
      });
    }

    // Historical closed loan EMI (for earlier years of the 10-year timeline)
    if (
      mIdx >= closedLoanStartIndex &&
      mIdx < closedLoanStartIndex + profile.closedLoan.totalMonths
    ) {
      recordExpense({
        accountId: bankIdStr,
        categoryKey: 'emi-loans',
        amountMinor: toMinor(closedLoanEmiMajor),
        day: 10,
        merchant: profile.closedLoan.lender,
        notes: `Loan installment (${monthKey})`,
        paymentMethod: 'netbanking',
        tags: ['recurring'],
      });
    }

    // Groceries (2 trips per month)
    for (let g = 0; g < 2; g += 1) {
      recordExpense({
        accountId: g === 0 ? bankIdStr : walletIdStr,
        categoryKey: 'groceries',
        amountMinor: toMinor(
          (profile.startGroceriesMajor / 2) * inflationFactor * randomBetween(rng, 0.82, 1.22),
        ),
        day: g === 0 ? 6 + Math.floor(rng() * 5) : 19 + Math.floor(rng() * 6),
        merchant: pickOne(rng, profile.merchants.groceries),
        notes: 'Household groceries',
        paymentMethod: g === 0 ? 'upi' : 'card',
        tags: ['essential', 'family'],
      });
    }

    // Food & Dining (2 outings per month)
    for (let d = 0; d < 2; d += 1) {
      recordExpense({
        accountId: d === 0 ? cardIdStr : walletIdStr,
        categoryKey: 'food',
        amountMinor: toMinor(
          (profile.startDiningMajor / 2) * inflationFactor * randomBetween(rng, 0.7, 1.4),
        ),
        day: d === 0 ? 8 + Math.floor(rng() * 6) : 20 + Math.floor(rng() * 7),
        merchant: pickOne(rng, profile.merchants.dining),
        notes: d === 0 ? 'Weekend dinner' : 'Coffee and lunch',
        paymentMethod: d === 0 ? 'card' : 'upi',
        tags: [],
      });
    }

    // Utilities (subtle summer peak in Apr-Jun)
    const seasonalUtility =
      month >= 3 && month <= 5 ? 1.28 : month === 11 || month === 0 ? 1.08 : 1.0;
    recordExpense({
      accountId: bankIdStr,
      categoryKey: 'bills-utilities',
      amountMinor: toMinor(
        profile.startUtilitiesMajor *
          inflationFactor *
          seasonalUtility *
          randomBetween(rng, 0.88, 1.15),
      ),
      day: 12,
      merchant: profile.electricProvider,
      notes: `Utility bill for ${monthKey}`,
      paymentMethod: 'netbanking',
      tags: ['essential', 'recurring'],
    });

    // Mobile & Internet
    recordExpense({
      accountId: bankIdStr,
      categoryKey: 'mobile-internet',
      amountMinor: toMinor(profile.startInternetMajor * Math.pow(1.02, yearsElapsed)),
      day: 14,
      merchant: profile.internetProvider,
      notes: 'Broadband and mobile plan',
      paymentMethod: 'upi',
      tags: ['essential', 'recurring'],
    });

    // Transport / Fuel (2 entries)
    for (let t = 0; t < 2; t += 1) {
      recordExpense({
        accountId: t === 0 ? cardIdStr : cashIdStr,
        categoryKey: t === 0 ? 'fuel' : 'transport',
        amountMinor: toMinor(
          (profile.startTransportMajor / 2) * inflationFactor * randomBetween(rng, 0.75, 1.28),
        ),
        day: t === 0 ? 9 + Math.floor(rng() * 5) : 17 + Math.floor(rng() * 8),
        merchant: pickOne(rng, profile.merchants.transport),
        notes: t === 0 ? 'Fuel refill' : 'Commute and transit',
        paymentMethod: t === 0 ? 'card' : 'cash',
        tags: ['essential'],
      });
    }

    // Shopping (higher during Oct-Dec festive/holiday season)
    const seasonalShop = month >= 9 && month <= 11 ? 1.45 : 1.0;
    recordExpense({
      accountId: cardIdStr,
      categoryKey: 'shopping',
      amountMinor: toMinor(
        profile.startShoppingMajor *
          inflationFactor *
          seasonalShop *
          randomBetween(rng, 0.55, 1.45),
      ),
      day: 15 + Math.floor(rng() * 10),
      merchant: pickOne(rng, profile.merchants.shopping),
      notes: month >= 9 ? 'Seasonal shopping' : 'Personal and home items',
      paymentMethod: 'card',
      tags: [],
    });

    // Subscriptions & Entertainment
    recordExpense({
      accountId: cardIdStr,
      categoryKey: 'subscriptions',
      amountMinor: toMinor(profile.startEntertainmentMajor * 0.55 * Math.pow(1.03, yearsElapsed)),
      day: 18,
      merchant: 'Streaming & Cloud Bundle',
      notes: 'Monthly digital subscriptions',
      paymentMethod: 'card',
      tags: ['recurring'],
    });

    if (rng() < 0.75) {
      recordExpense({
        accountId: walletIdStr,
        categoryKey: 'entertainment',
        amountMinor: toMinor(
          profile.startEntertainmentMajor * 0.5 * inflationFactor * randomBetween(rng, 0.65, 1.45),
        ),
        day: 21 + Math.floor(rng() * 6),
        merchant: pickOne(rng, profile.merchants.entertainment),
        notes: 'Movies and leisure',
        paymentMethod: 'upi',
        tags: [],
      });
    }

    // Insurance (monthly equivalent)
    recordExpense({
      accountId: bankIdStr,
      categoryKey: 'insurance',
      amountMinor: toMinor(profile.startInsuranceMonthlyMajor * Math.pow(1.03, yearsElapsed)),
      day: 22,
      merchant: profile.insuranceProvider,
      notes: 'Health and life coverage premium',
      paymentMethod: 'netbanking',
      tags: ['essential', 'tax-saving', 'recurring'],
    });

    // Healthcare (~every other month)
    if (rng() < 0.5) {
      recordExpense({
        accountId: bankIdStr,
        categoryKey: 'health',
        amountMinor: toMinor(
          profile.startHealthMajor * inflationFactor * randomBetween(rng, 0.7, 2.1),
        ),
        day: 11 + Math.floor(rng() * 15),
        merchant: pickOne(rng, profile.merchants.health),
        notes: 'Pharmacy and checkup',
        paymentMethod: 'upi',
        tags: ['essential'],
      });
    }

    // Personal Care (~every other month)
    if (rng() < 0.45) {
      recordExpense({
        accountId: cashIdStr,
        categoryKey: 'personal-care',
        amountMinor: toMinor(
          profile.startEntertainmentMajor * 0.75 * inflationFactor * randomBetween(rng, 0.65, 1.3),
        ),
        day: 13 + Math.floor(rng() * 12),
        merchant: pickOne(rng, profile.merchants.personalCare),
        notes: 'Fitness and grooming',
        paymentMethod: 'cash',
        tags: [],
      });
    }

    // Annual travel trips (May & November)
    if (month === 4 || month === 10) {
      recordExpense({
        accountId: cardIdStr,
        categoryKey: 'travel',
        amountMinor: toMinor(
          (profile.annualTravelBudgetMajor / 2) * inflationFactor * randomBetween(rng, 0.8, 1.25),
        ),
        day: 16,
        merchant: pickOne(rng, profile.merchants.travel),
        notes: month === 4 ? 'Summer trip booking' : 'Year-end holiday travel',
        paymentMethod: 'card',
        tags: ['travel', 'family'],
      });
    }

    // Gifts & Donations (occasional)
    if (month === 9 || rng() < 0.2) {
      recordExpense({
        accountId: bankIdStr,
        categoryKey: 'gifts-donations',
        amountMinor: toMinor(
          profile.startShoppingMajor * 0.65 * inflationFactor * randomBetween(rng, 0.6, 1.5),
        ),
        day: 24,
        merchant: pickOne(rng, profile.merchants.gifts),
        notes: month === 9 ? 'Annual giving and gifts' : 'Occasion gift',
        paymentMethod: 'upi',
        tags: ['family'],
      });
    }

    // Monthly Transfer: Primary Bank -> Emergency Savings Reserve
    const savingsTransferMinor = toMinor(baseSalaryMajor * profile.savingsTransferRatio);
    const saveTxDate = clampDate(year, month, 4, now);
    transferDocs.push({
      userId,
      fromAccountId: bankIdStr,
      toAccountId: savingsIdStr,
      amountMinor: savingsTransferMinor,
      feeMinor: 0,
      currency: profile.currency,
      note: 'Automated monthly savings transfer',
      occurredAt: saveTxDate,
      deletedAt: null,
      createdAt: saveTxDate,
      updatedAt: saveTxDate,
    });
    addDelta(bankIdStr, -savingsTransferMinor);
    addDelta(savingsIdStr, savingsTransferMinor);
    runningBankMinor -= savingsTransferMinor;
    runningSavingsMinor += savingsTransferMinor;

    // Periodic top-ups for Cash & Wallet so balances stay realistic
    const cashTopUpMinor = toMinor(
      Math.max(
        10,
        (profile.startTransportMajor * 0.6 + profile.startEntertainmentMajor * 0.4) *
          inflationFactor,
      ),
    );
    const walletTopUpMinor = toMinor(
      Math.max(
        10,
        (profile.startGroceriesMajor * 0.55 + profile.startDiningMajor * 0.55) * inflationFactor,
      ),
    );
    const topUpDate = clampDate(year, month, 2, now);
    transferDocs.push(
      {
        userId,
        fromAccountId: bankIdStr,
        toAccountId: cashIdStr,
        amountMinor: cashTopUpMinor,
        feeMinor: 0,
        currency: profile.currency,
        note: 'ATM cash withdrawal',
        occurredAt: topUpDate,
        deletedAt: null,
        createdAt: topUpDate,
        updatedAt: topUpDate,
      },
      {
        userId,
        fromAccountId: bankIdStr,
        toAccountId: walletIdStr,
        amountMinor: walletTopUpMinor,
        feeMinor: 0,
        currency: profile.currency,
        note: 'Monthly wallet load',
        occurredAt: topUpDate,
        deletedAt: null,
        createdAt: topUpDate,
        updatedAt: topUpDate,
      },
    );
    addDelta(bankIdStr, -(cashTopUpMinor + walletTopUpMinor));
    addDelta(cashIdStr, cashTopUpMinor);
    addDelta(walletIdStr, walletTopUpMinor);
    runningBankMinor -= cashTopUpMinor + walletTopUpMinor;
    runningCashMinor += cashTopUpMinor;
    runningWalletMinor += walletTopUpMinor;

    // Credit Card Settlement Transfer (pay off previous balance; keep small current-month balance on final month)
    const isFinalMonth = mIdx === monthSlots.length - 1;
    const cardSettleMinor = isFinalMonth
      ? Math.max(0, Math.round(monthCardSpendMinor * 0.55))
      : Math.max(0, -runningCardMinor);
    if (cardSettleMinor > 0) {
      const settleDate = clampDate(year, month, 25, now);
      transferDocs.push({
        userId,
        fromAccountId: bankIdStr,
        toAccountId: cardIdStr,
        amountMinor: cardSettleMinor,
        feeMinor: 0,
        currency: profile.currency,
        note: `Credit card bill settlement (${monthKey})`,
        occurredAt: settleDate,
        deletedAt: null,
        createdAt: settleDate,
        updatedAt: settleDate,
      });
      addDelta(bankIdStr, -cardSettleMinor);
      addDelta(cardIdStr, cardSettleMinor);
      runningBankMinor -= cardSettleMinor;
      runningCardMinor += cardSettleMinor;
    }

    // Monthly SIP investments across all holdings (step-up slightly every 2 years)
    let monthInvestmentsMinor = 0;
    for (let hIdx = 0; hIdx < profile.holdings.length; hIdx += 1) {
      const h = profile.holdings[hIdx];
      const hId = holdingIds[hIdx];
      if (!h || !hId) continue;

      const prevPrice = holdingUnitPrice[hIdx] ?? h.startPriceMajor;
      const monthlyDrift = Math.pow(1 + h.annualGrowthRate, 1 / 12) - 1;
      const shock = h.volatility > 0 ? randomBetween(rng, -h.volatility, h.volatility) : 0;
      // Keep gentle market downturn in early 2020 (COVID) for authentic 10-year curve
      const marketShock = year === 2020 && month === 2 && h.volatility > 0.02 ? -0.14 : shock;
      const nextPrice = Math.max(
        h.startPriceMajor * 0.55,
        prevPrice * (1 + monthlyDrift + marketShock),
      );
      holdingUnitPrice[hIdx] = nextPrice;

      const stepUp = Math.pow(1.05, Math.floor(mIdx / 24));
      const sipMajor = h.monthlySipMajor * stepUp;
      const unitPriceMinor = toMinor(nextPrice);
      const qtyBought = Number((sipMajor / nextPrice).toFixed(4));
      const totalSipMinor = Math.max(1, Math.round(qtyBought * unitPriceMinor));
      const sipDate = clampDate(year, month, 7 + hIdx, now);

      holdingQty[hIdx] = Number(((holdingQty[hIdx] ?? 0) + qtyBought).toFixed(4));
      holdingCostMinor[hIdx] = (holdingCostMinor[hIdx] ?? 0) + totalSipMinor;

      investmentTxDocs.push({
        userId,
        holdingId: hId.toHexString(),
        type: mIdx === 0 ? 'buy' : 'sip',
        quantity: qtyBought,
        price: unitPriceMinor,
        fees: 0,
        date: sipDate,
        accountId: bankIdStr,
        notes: `${monthKey} systematic investment`,
        linkedIncomeId: null,
        deletedAt: null,
        createdAt: sipDate,
        updatedAt: sipDate,
      });

      // Keep snapshot cache entries strictly within recent 12 months (TTL index = 400 days)
      if (
        mIdx >= TOTAL_MONTHS - 12 &&
        !seenSnapshotSymbols.has(`${profile.currency}:${h.symbol}`)
      ) {
        const changeMajor = nextPrice - prevPrice;
        const changePercent =
          prevPrice > 0 ? Number(((changeMajor / prevPrice) * 100).toFixed(2)) : 0;
        snapshotDocsToInsert.push({
          symbol: h.symbol,
          assetType: h.assetType,
          exchange: h.exchange,
          currency: profile.currency,
          price: unitPriceMinor,
          change: Math.round(changeMajor * MAJOR_TO_MINOR),
          changePercent,
          provider: 'historical-seed',
          fetchedAt: clampDate(year, month, 28, now),
        });
      }

      // Semi-annual dividend / interest payout
      if (h.dividendYieldAnnual > 0 && (month === 2 || month === 8)) {
        const holdingValueMajor = (holdingQty[hIdx] ?? 0) * nextPrice;
        const dividendMinor = toMinor(holdingValueMajor * (h.dividendYieldAnnual / 2));
        const divDate = clampDate(year, month, 26, now);
        investmentTxDocs.push({
          userId,
          holdingId: hId.toHexString(),
          type: h.assetType === 'bond' ? 'interest' : 'dividend',
          quantity: 0,
          price: dividendMinor,
          fees: 0,
          date: divDate,
          accountId: bankIdStr,
          notes: `${h.symbol} payout`,
          linkedIncomeId: null,
          deletedAt: null,
          createdAt: divDate,
          updatedAt: divDate,
        });
        incomeDocs.push({
          userId,
          accountId: bankIdStr,
          categoryId: getIncomeCat('dividend'),
          amount: dividendMinor,
          currency: profile.currency,
          date: divDate,
          title: `${h.name} Dividend`,
          notes: `Semi-annual distribution (${h.symbol})`,
          tags: ['recurring'],
          attachments: [],
          isRecurring: false,
          recurrenceRule: null,
          recurrenceParentId: null,
          recurrenceOccurrenceKey: null,
          status: 'received',
          isDemo: false,
          deletedAt: null,
          createdAt: divDate,
          updatedAt: divDate,
        });
        addDelta(bankIdStr, dividendMinor);
        runningBankMinor += dividendMinor;
        monthIncomeMinor += dividendMinor;
      }

      monthInvestmentsMinor += Math.round((holdingQty[hIdx] ?? 0) * unitPriceMinor);
    }

    // Track monthly cashflow summary
    monthlyCashflow.set(monthKey, {
      income: monthIncomeMinor,
      expense: monthExpenseMinor,
      savings: savingsTransferMinor,
    });

    // Compute physical asset & liability values for this month snapshot
    const monthsAgoFromEnd = TOTAL_MONTHS - 1 - mIdx;
    const assetBreakdown: { type: string; valueMinor: number }[] = [];
    let monthAssetsMinor = 0;

    if (monthsAgoFromEnd <= profile.propertyMonthsAgo) {
      const heldYears = (profile.propertyMonthsAgo - monthsAgoFromEnd) / 12;
      const propMinor = toMinor(
        profile.propertyPurchaseMajor *
          Math.pow(1 + profile.propertyAppreciationRate / 100, heldYears),
      );
      assetBreakdown.push({ type: 'property', valueMinor: propMinor });
      monthAssetsMinor += propMinor;
    }

    if (monthsAgoFromEnd <= profile.vehicleMonthsAgo) {
      const heldYears = (profile.vehicleMonthsAgo - monthsAgoFromEnd) / 12;
      const vehMinor = toMinor(
        Math.max(
          profile.vehiclePurchaseMajor * 0.25,
          profile.vehiclePurchaseMajor * Math.pow(0.87, heldYears),
        ),
      );
      assetBreakdown.push({ type: 'vehicle', valueMinor: vehMinor });
      monthAssetsMinor += vehMinor;
    }

    const goldValueMinor = toMinor(
      profile.goldPhysicalGrams * profile.goldUnitPurchaseMajor * Math.pow(1.085, yearsElapsed),
    );
    assetBreakdown.push({ type: 'gold_physical', valueMinor: goldValueMinor });
    monthAssetsMinor += goldValueMinor;

    let monthLiabilitiesMinor = 0;
    if (mIdx >= activeLoanStartIndex) {
      const paidMonths = mIdx - activeLoanStartIndex + 1;
      monthLiabilitiesMinor += toMinor(
        remainingLoanBalanceMajor(
          profile.activeLoan.principalMajor,
          profile.activeLoan.annualRatePercent,
          profile.activeLoan.totalMonths,
          paidMonths,
        ),
      );
    }

    let monthBorrowedLoansMinor = 0;
    if (
      mIdx >= closedLoanStartIndex &&
      mIdx < closedLoanStartIndex + profile.closedLoan.totalMonths
    ) {
      const paidMonths = mIdx - closedLoanStartIndex + 1;
      monthBorrowedLoansMinor += toMinor(
        remainingLoanBalanceMajor(
          profile.closedLoan.principalMajor,
          profile.closedLoan.annualRatePercent,
          profile.closedLoan.totalMonths,
          paidMonths,
        ),
      );
    }

    const positiveAccountsMinor =
      runningBankMinor + runningSavingsMinor + runningCashMinor + runningWalletMinor;
    const creditCardDebtMinor = runningCardMinor < 0 ? Math.abs(runningCardMinor) : 0;

    snapshotHistoryPoints.push({
      monthKey,
      snapshotDate: clampDate(year, month, 28, now),
      accountsMinor: positiveAccountsMinor,
      creditCardDebtMinor,
      investmentsMinor: monthInvestmentsMinor,
      assetsMinor: monthAssetsMinor,
      liabilitiesMinor: monthLiabilitiesMinor,
      borrowedLoansMinor: monthBorrowedLoansMinor,
      assetBreakdown,
    });
  }

  for (const h of profile.holdings) {
    seenSnapshotSymbols.add(`${profile.currency}:${h.symbol}`);
  }

  // Ensure bank opening balance keeps running historical balances realistically positive
  const minBankOpeningMinor = toMinor(profile.openingBankMajor);
  const bankFinalDelta = accountDeltas.get(bankIdStr) ?? 0;
  const bankOpeningMinor =
    minBankOpeningMinor + bankFinalDelta < toMinor(profile.startMonthlySalaryMajor * 0.5)
      ? Math.abs(bankFinalDelta) + toMinor(profile.startMonthlySalaryMajor * 2.5)
      : minBankOpeningMinor;
  const bankAdjustmentMinor = bankOpeningMinor - minBankOpeningMinor;

  const savingsOpeningMinor = toMinor(profile.openingSavingsMajor);
  const cashOpeningMinor = toMinor(profile.openingCashMajor);
  const walletOpeningMinor = toMinor(profile.openingWalletMajor);

  const bankCurrentMinor = bankOpeningMinor + bankFinalDelta;
  const savingsCurrentMinor = savingsOpeningMinor + (accountDeltas.get(savingsIdStr) ?? 0);
  const cashCurrentMinor = Math.max(
    toMinor(profile.openingCashMajor * 0.4),
    cashOpeningMinor + (accountDeltas.get(cashIdStr) ?? 0),
  );
  const walletCurrentMinor = Math.max(
    toMinor(profile.openingWalletMajor * 0.4),
    walletOpeningMinor + (accountDeltas.get(walletIdStr) ?? 0),
  );
  const cardCurrentMinor = Math.min(0, accountDeltas.get(cardIdStr) ?? 0);

  // Recompute cash/wallet opening so ledger matches exactly
  const adjustedCashOpening = cashCurrentMinor - (accountDeltas.get(cashIdStr) ?? 0);
  const adjustedWalletOpening = walletCurrentMinor - (accountDeltas.get(walletIdStr) ?? 0);

  const accountDocs = [
    {
      _id: bankId,
      userId,
      name: profile.bankLabel,
      type: 'bank',
      bankName: 'Central Bank',
      last4: '4821',
      currency: profile.currency,
      openingBalance: bankOpeningMinor,
      currentBalance: bankCurrentMinor,
      color: 'sky' as CategoryTone,
      icon: 'landmark' as CategoryIconKey,
      isDefault: true,
      isArchived: false,
      sortOrder: 1,
      creditLimit: null,
      billingDay: null,
      dueDay: null,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    },
    {
      _id: savingsId,
      userId,
      name: profile.savingsLabel,
      type: 'savings',
      bankName: 'Reserve Bank',
      last4: '9104',
      currency: profile.currency,
      openingBalance: savingsOpeningMinor,
      currentBalance: savingsCurrentMinor,
      color: 'emerald' as CategoryTone,
      icon: 'piggy-bank' as CategoryIconKey,
      isDefault: false,
      isArchived: false,
      sortOrder: 2,
      creditLimit: null,
      billingDay: null,
      dueDay: null,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    },
    {
      _id: cashId,
      userId,
      name: 'Cash Wallet',
      type: 'cash',
      bankName: null,
      last4: null,
      currency: profile.currency,
      openingBalance: adjustedCashOpening,
      currentBalance: cashCurrentMinor,
      color: 'teal' as CategoryTone,
      icon: 'wallet' as CategoryIconKey,
      isDefault: false,
      isArchived: false,
      sortOrder: 3,
      creditLimit: null,
      billingDay: null,
      dueDay: null,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    },
    {
      _id: walletId,
      userId,
      name: profile.walletLabel,
      type: 'wallet',
      bankName: null,
      last4: null,
      currency: profile.currency,
      openingBalance: adjustedWalletOpening,
      currentBalance: walletCurrentMinor,
      color: 'indigo' as CategoryTone,
      icon: 'wifi' as CategoryIconKey,
      isDefault: false,
      isArchived: false,
      sortOrder: 4,
      creditLimit: null,
      billingDay: null,
      dueDay: null,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    },
    {
      _id: cardId,
      userId,
      name: profile.cardLabel,
      type: 'credit_card',
      bankName: 'Central Bank',
      last4: '7742',
      currency: profile.currency,
      openingBalance: 0,
      currentBalance: cardCurrentMinor,
      color: 'rose' as CategoryTone,
      icon: 'credit-card' as CategoryIconKey,
      isDefault: false,
      isArchived: false,
      sortOrder: 5,
      creditLimit: toMinor(profile.cardCreditLimitMajor),
      billingDay: 12,
      dueDay: 25,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    },
  ];

  // Insert core ledger batches
  await AccountModel.insertMany(accountDocs);
  await IncomeModel.insertMany(incomeDocs);
  await ExpenseModel.insertMany(expenseDocs);
  await TransferModel.insertMany(transferDocs);

  // 6. Budgets (calibrated to current year's inflated baseline)
  const latestInflation = Math.pow(1.045, (TOTAL_MONTHS - 1) / 12);
  const currentSalaryMajor =
    profile.startMonthlySalaryMajor *
    Math.pow(1 + profile.annualSalaryGrowth, Math.floor((TOTAL_MONTHS - 1) / 12));
  const budgetDocs = [
    { categoryId: null, amount: toMinor(currentSalaryMajor * 0.72), alertThreshold: 80 },
    {
      categoryId: getExpenseCat('groceries'),
      amount: toMinor(profile.startGroceriesMajor * latestInflation * 1.15),
      alertThreshold: 80,
    },
    {
      categoryId: getExpenseCat('food'),
      amount: toMinor(profile.startDiningMajor * latestInflation * 1.15),
      alertThreshold: 80,
    },
    {
      categoryId: getExpenseCat('shopping'),
      amount: toMinor(profile.startShoppingMajor * latestInflation * 1.2),
      alertThreshold: 75,
    },
    {
      categoryId: getExpenseCat('bills-utilities'),
      amount: toMinor(profile.startUtilitiesMajor * latestInflation * 1.25),
      alertThreshold: 85,
    },
    {
      categoryId: getExpenseCat('transport'),
      amount: toMinor(profile.startTransportMajor * latestInflation * 1.15),
      alertThreshold: 80,
    },
    {
      categoryId: getExpenseCat('entertainment'),
      amount: toMinor(profile.startEntertainmentMajor * latestInflation * 1.2),
      alertThreshold: 80,
    },
  ].map((b) => ({
    userId,
    categoryId: b.categoryId,
    period: 'monthly',
    amount: b.amount,
    alertThreshold: b.alertThreshold,
    thresholdAlertSentMonth: null,
    exceededAlertSentMonth: null,
    isDemo: false,
    deletedAt: null,
    createdAt: accountCreatedAt,
    updatedAt: now,
  }));
  await BudgetModel.insertMany(budgetDocs);

  // 7. Holdings, Investment Transactions, Price Snapshots, Watchlist
  const holdingDocs = profile.holdings.map((h, idx) => {
    const _id = holdingIds[idx];
    const qty = holdingQty[idx] ?? 0;
    const costMinor = holdingCostMinor[idx] ?? 0;
    const avgBuyPriceMinor =
      qty > 0 ? Math.max(1, Math.round(costMinor / qty)) : toMinor(h.startPriceMajor);
    return {
      _id,
      userId,
      assetType: h.assetType,
      symbol: h.symbol,
      name: h.name,
      exchange: h.exchange,
      quantity: qty,
      avgBuyPrice: avgBuyPriceMinor,
      currency: profile.currency,
      accountId: bankIdStr,
      notes: 'Long-term portfolio allocation',
      fixedReturn: h.fixedReturn
        ? {
            annualRatePercent: h.fixedReturn.annualRatePercent,
            startDate: accountCreatedAt,
            maturityDate: addMonthsUtc(accountCreatedAt, 180),
            compoundingFrequency: h.fixedReturn.compoundingFrequency,
            monthlyInstallmentMinor: toMinor(h.monthlySipMajor),
          }
        : null,
      sip: {
        amountMinor: toMinor(
          h.monthlySipMajor * Math.pow(1.05, Math.floor((TOTAL_MONTHS - 1) / 24)),
        ),
        frequency: 'monthly',
        dayOfMonth: Math.min(28, 7 + idx),
        nextRunAt: addMonthsUtc(lastSlot.start, 1),
        active: true,
        autoPostAccountId: bankIdStr,
      },
      lossAlertThresholdPercent: 12,
      autoPostIncome: false,
      lastLossAlertAt: null,
      lastSipRemindedAt: null,
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    };
  });
  await HoldingModel.insertMany(holdingDocs);
  await InvestmentTransactionModel.insertMany(investmentTxDocs);
  if (snapshotDocsToInsert.length > 0) {
    await PriceSnapshotModel.insertMany(snapshotDocsToInsert);
  }
  await WatchlistModel.create({
    userId,
    symbols: profile.watchlist.map((w) => ({
      symbol: w.symbol,
      name: w.name,
      assetType: w.assetType,
      exchange: w.exchange,
      currency: profile.currency,
      addedAt: now,
    })),
    deletedAt: null,
  });

  // 8. Bills & Recent 24 Months of BillPayments
  const billSpecs = [
    {
      name: 'Electricity & Power',
      type: 'utility',
      amount: toMinor(profile.startUtilitiesMajor * latestInflation),
      dueDay: 12,
      provider: profile.electricProvider,
      categoryKey: 'bills-utilities',
      autoPay: true,
    },
    {
      name: 'Broadband & Mobile Plan',
      type: 'utility',
      amount: toMinor(profile.startInternetMajor * Math.pow(1.02, 10)),
      dueDay: 14,
      provider: profile.internetProvider,
      categoryKey: 'mobile-internet',
      autoPay: true,
    },
    {
      name: 'Streaming & Cloud Suite',
      type: 'subscription',
      amount: toMinor(profile.startEntertainmentMajor * 0.55 * Math.pow(1.03, 10)),
      dueDay: 18,
      provider: 'Digital Media Bundle',
      categoryKey: 'subscriptions',
      autoPay: true,
    },
    {
      name: 'Health & Term Insurance',
      type: 'insurance',
      amount: toMinor(profile.startInsuranceMonthlyMajor * Math.pow(1.03, 10)),
      dueDay: 22,
      provider: profile.insuranceProvider,
      categoryKey: 'insurance',
      autoPay: false,
    },
    {
      name: profile.cardLabel,
      type: 'credit_card',
      amount: Math.max(toMinor(100), Math.abs(cardCurrentMinor)),
      dueDay: 25,
      provider: 'Central Bank',
      categoryKey: 'shopping',
      autoPay: false,
    },
  ] as const;

  const billPaymentDocs: Array<Record<string, unknown>> = [];
  for (const spec of billSpecs) {
    const billId = new Types.ObjectId();
    await BillModel.create({
      _id: billId,
      userId,
      name: spec.name,
      normalizedName: spec.name.toLowerCase(),
      type: spec.type,
      amount: spec.amount,
      amountType: spec.type === 'utility' || spec.type === 'credit_card' ? 'estimated' : 'fixed',
      currency: profile.currency,
      frequency: 'monthly',
      customIntervalDays: null,
      dueDay: spec.dueDay,
      dueDate: null,
      reminderDaysBefore: [7, 3, 1],
      accountId: bankIdStr,
      categoryId: getExpenseCat(spec.categoryKey),
      autoPay: spec.autoPay,
      status: 'active',
      startDate: accountCreatedAt,
      endDate: null,
      provider: spec.provider,
      notes: `Recurring monthly ${spec.type.replace('_', ' ')}`,
      url: '',
      priceHistory: [],
      dueDateOverrides: [],
      isDemo: false,
      deletedAt: null,
      createdAt: accountCreatedAt,
      updatedAt: now,
    });

    const recentSlots = monthSlots.slice(-24);
    for (let i = 0; i < recentSlots.length; i += 1) {
      const s = recentSlots[i];
      if (!s) continue;
      const rawDue = new Date(Date.UTC(s.year, s.month, spec.dueDay, 10, 0, 0));
      const isFutureThisMonth = rawDue.getTime() > now.getTime();
      billPaymentDocs.push({
        userId,
        billId: billId.toHexString(),
        dueDate: rawDue,
        dueDateKey: toDateKey(rawDue),
        paidDate: isFutureThisMonth ? null : rawDue,
        amount: spec.amount,
        currency: profile.currency,
        expenseId: null,
        status: isFutureThisMonth ? 'upcoming' : 'paid',
        snoozedUntil: null,
        notes: isFutureThisMonth ? '' : 'Paid on time',
        deletedAt: null,
        createdAt: s.start,
        updatedAt: now,
      });
    }
  }
  await BillPaymentModel.insertMany(billPaymentDocs);

  // 9. Loans & Loan Payments
  const activeLoanId = new Types.ObjectId();
  const activeLoanStartDate = addMonthsUtc(lastSlot.start, -profile.activeLoan.startedMonthsAgo);
  await LoanModel.create({
    _id: activeLoanId,
    userId,
    direction: 'borrowed',
    counterparty: {
      name: profile.activeLoan.lender,
      normalizedName: profile.activeLoan.lender.toLowerCase(),
      contact: '',
    },
    principal: toMinor(profile.activeLoan.principalMajor),
    currency: profile.currency,
    interestType: 'compound',
    interestRate: profile.activeLoan.annualRatePercent,
    startDate: activeLoanStartDate,
    dueDate: addMonthsUtc(activeLoanStartDate, profile.activeLoan.totalMonths),
    status: 'active',
    emi: {
      amount: toMinor(activeLoanEmiMajor),
      frequency: 'monthly',
      nextDueDate: addMonthsUtc(lastSlot.start, 1),
      totalInstallments: profile.activeLoan.totalMonths,
    },
    notes: `${profile.activeLoan.label} financed through ${profile.activeLoan.lender}`,
    attachments: [],
    notifyCounterpartyOnOverdue: false,
    lastOverdueNotifiedAt: null,
    isDemo: false,
    deletedAt: null,
    createdAt: activeLoanStartDate,
    updatedAt: now,
  });

  const loanPaymentDocs: Array<Record<string, unknown>> = [];
  for (let i = 0; i <= profile.activeLoan.startedMonthsAgo; i += 1) {
    const paySlot = monthSlots[activeLoanStartIndex + i];
    if (!paySlot) continue;
    const payDate = clampDate(paySlot.year, paySlot.month, 5, now);
    loanPaymentDocs.push({
      userId,
      loanId: activeLoanId.toHexString(),
      amount: toMinor(activeLoanEmiMajor),
      date: payDate,
      accountId: bankIdStr,
      type: 'full',
      notes: `Installment #${i + 1}`,
      linkedTransactionKind: null,
      linkedTransactionId: null,
      deletedAt: null,
      createdAt: payDate,
      updatedAt: payDate,
    });
  }

  // Closed historical loan
  const closedLoanId = new Types.ObjectId();
  const closedLoanStartDate = addMonthsUtc(lastSlot.start, -profile.closedLoan.startedMonthsAgo);
  await LoanModel.create({
    _id: closedLoanId,
    userId,
    direction: 'borrowed',
    counterparty: {
      name: profile.closedLoan.lender,
      normalizedName: profile.closedLoan.lender.toLowerCase(),
      contact: '',
    },
    principal: toMinor(profile.closedLoan.principalMajor),
    currency: profile.currency,
    interestType: 'compound',
    interestRate: profile.closedLoan.annualRatePercent,
    startDate: closedLoanStartDate,
    dueDate: addMonthsUtc(closedLoanStartDate, profile.closedLoan.totalMonths),
    status: 'closed',
    emi: {
      amount: toMinor(closedLoanEmiMajor),
      frequency: 'monthly',
      nextDueDate: addMonthsUtc(closedLoanStartDate, profile.closedLoan.totalMonths),
      totalInstallments: profile.closedLoan.totalMonths,
    },
    notes: profile.closedLoan.note,
    attachments: [],
    notifyCounterpartyOnOverdue: false,
    lastOverdueNotifiedAt: null,
    isDemo: false,
    deletedAt: null,
    createdAt: closedLoanStartDate,
    updatedAt: addMonthsUtc(closedLoanStartDate, profile.closedLoan.totalMonths),
  });

  // Friendly active/partial loan
  const friendlyLoanId = new Types.ObjectId();
  const friendlyStartDate = addMonthsUtc(lastSlot.start, -profile.friendlyLoan.monthsAgo);
  const friendlyPaidMinor = toMinor(
    profile.friendlyLoan.principalMajor * profile.friendlyLoan.paidRatio,
  );
  await LoanModel.create({
    _id: friendlyLoanId,
    userId,
    direction: profile.friendlyLoan.direction,
    counterparty: {
      name: profile.friendlyLoan.counterparty,
      normalizedName: profile.friendlyLoan.counterparty.toLowerCase(),
      contact: '',
    },
    principal: toMinor(profile.friendlyLoan.principalMajor),
    currency: profile.currency,
    interestType: 'none',
    interestRate: 0,
    startDate: friendlyStartDate,
    dueDate: addMonthsUtc(lastSlot.start, 4),
    status: 'partial',
    emi: null,
    notes: profile.friendlyLoan.note,
    attachments: [],
    notifyCounterpartyOnOverdue: false,
    lastOverdueNotifiedAt: null,
    isDemo: false,
    deletedAt: null,
    createdAt: friendlyStartDate,
    updatedAt: now,
  });
  loanPaymentDocs.push({
    userId,
    loanId: friendlyLoanId.toHexString(),
    amount: friendlyPaidMinor,
    date: addMonthsUtc(friendlyStartDate, 2),
    accountId: bankIdStr,
    type: 'principal',
    notes: 'Partial repayment received',
    linkedTransactionKind: null,
    linkedTransactionId: null,
    deletedAt: null,
    createdAt: addMonthsUtc(friendlyStartDate, 2),
    updatedAt: now,
  });
  await LoanPaymentModel.insertMany(loanPaymentDocs);

  // 10. Assets, Liabilities, and 126 Monthly Net Worth Snapshots
  const propertyStart = addMonthsUtc(lastSlot.start, -profile.propertyMonthsAgo);
  const vehicleStart = addMonthsUtc(lastSlot.start, -profile.vehicleMonthsAgo);
  const propertyYears = profile.propertyMonthsAgo / 12;
  const vehicleYears = profile.vehicleMonthsAgo / 12;
  const propertyCurrentMinor = toMinor(
    profile.propertyPurchaseMajor *
      Math.pow(1 + profile.propertyAppreciationRate / 100, propertyYears),
  );
  const vehicleCurrentMinor = toMinor(
    Math.max(
      profile.vehiclePurchaseMajor * 0.25,
      profile.vehiclePurchaseMajor * Math.pow(0.87, vehicleYears),
    ),
  );
  const goldCurrentMinor = toMinor(
    profile.goldPhysicalGrams *
      profile.goldUnitPurchaseMajor *
      Math.pow(1.085, (TOTAL_MONTHS - 1) / 12),
  );

  const assetDocs: Array<{
    userId: string;
    name: string;
    type: PhysicalAssetType;
    currency: CurrencyCode;
    purchaseDate: Date;
    purchaseValue: number;
    currentValue: number;
    depreciationRate: number | null;
    appreciationRate: number | null;
    notes: string;
    documents: [];
    valuationHistory: {
      valueMinor: number;
      valuedAt: Date;
      source: 'initial' | 'projected';
      notes: string;
    }[];
    lastValuedAt: Date;
    aiValuationReminderEnabled: boolean;
    lastValuationReminderAt: null;
    isDemo: boolean;
    deletedAt: null;
  }> = [
    {
      userId,
      name: profile.propertyName,
      type: 'property',
      currency: profile.currency,
      purchaseDate: propertyStart,
      purchaseValue: toMinor(profile.propertyPurchaseMajor),
      currentValue: propertyCurrentMinor,
      depreciationRate: null,
      appreciationRate: profile.propertyAppreciationRate,
      notes: 'Long-term real estate holding',
      documents: [],
      valuationHistory: [
        {
          valueMinor: toMinor(profile.propertyPurchaseMajor),
          valuedAt: propertyStart,
          source: 'initial',
          notes: 'Purchase price',
        },
        {
          valueMinor: propertyCurrentMinor,
          valuedAt: now,
          source: 'projected',
          notes: 'Estimated market valuation',
        },
      ],
      lastValuedAt: now,
      aiValuationReminderEnabled: true,
      lastValuationReminderAt: null,
      isDemo: false,
      deletedAt: null,
    },
    {
      userId,
      name: profile.vehicleName,
      type: 'vehicle',
      currency: profile.currency,
      purchaseDate: vehicleStart,
      purchaseValue: toMinor(profile.vehiclePurchaseMajor),
      currentValue: vehicleCurrentMinor,
      depreciationRate: 13,
      appreciationRate: null,
      notes: 'Personal vehicle with annual depreciation',
      documents: [],
      valuationHistory: [
        {
          valueMinor: toMinor(profile.vehiclePurchaseMajor),
          valuedAt: vehicleStart,
          source: 'initial',
          notes: 'On-road purchase cost',
        },
        {
          valueMinor: vehicleCurrentMinor,
          valuedAt: now,
          source: 'projected',
          notes: 'Depreciated resale estimate',
        },
      ],
      lastValuedAt: now,
      aiValuationReminderEnabled: true,
      lastValuationReminderAt: null,
      isDemo: false,
      deletedAt: null,
    },
    {
      userId,
      name: `Physical Gold (${profile.goldPhysicalGrams}g)`,
      type: 'gold_physical',
      currency: profile.currency,
      purchaseDate: accountCreatedAt,
      purchaseValue: toMinor(profile.goldPhysicalGrams * profile.goldUnitPurchaseMajor),
      currentValue: goldCurrentMinor,
      depreciationRate: null,
      appreciationRate: 8.5,
      notes: 'Family gold coins and bullion reserve',
      documents: [],
      valuationHistory: [
        {
          valueMinor: toMinor(profile.goldPhysicalGrams * profile.goldUnitPurchaseMajor),
          valuedAt: accountCreatedAt,
          source: 'initial',
          notes: 'Original acquisition value',
        },
        {
          valueMinor: goldCurrentMinor,
          valuedAt: now,
          source: 'projected',
          notes: 'Current bullion estimate',
        },
      ],
      lastValuedAt: now,
      aiValuationReminderEnabled: true,
      lastValuationReminderAt: null,
      isDemo: false,
      deletedAt: null,
    },
  ];
  await AssetModel.insertMany(assetDocs);

  const activeLoanOutstandingMinor = toMinor(
    remainingLoanBalanceMajor(
      profile.activeLoan.principalMajor,
      profile.activeLoan.annualRatePercent,
      profile.activeLoan.totalMonths,
      profile.activeLoan.startedMonthsAgo + 1,
    ),
  );
  await LiabilityModel.create({
    userId,
    name: profile.activeLoan.label,
    type: profile.activeLoan.type,
    currency: profile.currency,
    outstanding: activeLoanOutstandingMinor,
    interestRate: profile.activeLoan.annualRatePercent,
    emi: toMinor(activeLoanEmiMajor),
    linkedLoanId: activeLoanId.toHexString(),
    lenderName: profile.activeLoan.lender,
    notes: `Linked to ${profile.activeLoan.label}`,
    isDemo: false,
    deletedAt: null,
  });

  // Net worth snapshots (align bank adjustment smoothly so final month reflects real accounts)
  const netWorthDocs = snapshotHistoryPoints.map((pt, idx) => {
    const accountsMinor =
      pt.accountsMinor +
      bankAdjustmentMinor +
      (idx === snapshotHistoryPoints.length - 1
        ? cashCurrentMinor -
          (adjustedCashOpening + (accountDeltas.get(cashIdStr) ?? 0)) +
          (walletCurrentMinor - (adjustedWalletOpening + (accountDeltas.get(walletIdStr) ?? 0)))
        : 0);
    const totalAssetsMinor = Math.max(0, accountsMinor) + pt.investmentsMinor + pt.assetsMinor;
    const totalLiabilitiesMinor =
      pt.creditCardDebtMinor + pt.liabilitiesMinor + pt.borrowedLoansMinor;
    return {
      userId,
      monthKey: pt.monthKey,
      snapshotDate: pt.snapshotDate,
      currency: profile.currency,
      accountsMinor,
      creditCardDebtMinor: pt.creditCardDebtMinor,
      investmentsMinor: pt.investmentsMinor,
      assetsMinor: pt.assetsMinor,
      liabilitiesMinor: pt.liabilitiesMinor,
      borrowedLoansMinor: pt.borrowedLoansMinor,
      totalAssetsMinor,
      totalLiabilitiesMinor,
      netWorthMinor: totalAssetsMinor - totalLiabilitiesMinor,
      assetBreakdown: pt.assetBreakdown,
      source: 'cron',
      deletedAt: null,
      createdAt: pt.snapshotDate,
      updatedAt: pt.snapshotDate,
    };
  });
  await NetWorthSnapshotModel.insertMany(netWorthDocs);

  // 11. Financial Goals & Deterministic Insights
  const emergencyTargetMinor = toMinor(currentSalaryMajor * 6);
  const retirementTargetMinor = toMinor(currentSalaryMajor * 180);
  const goalDocs = [
    {
      userId,
      name: '6-Month Emergency Reserve',
      targetMinor: emergencyTargetMinor,
      currentMinor: Math.min(emergencyTargetMinor, savingsCurrentMinor),
      currency: profile.currency,
      deadline: addMonthsUtc(now, 10),
      linkedAccountId: savingsIdStr,
      monthlyContributionMinor: toMinor(currentSalaryMajor * profile.savingsTransferRatio),
      status: savingsCurrentMinor >= emergencyTargetMinor ? 'completed' : 'active',
      notes: 'Keep liquid reserve covering six months of essential expenses',
      aiPlan: null,
      isDemo: false,
      deletedAt: null,
    },
    {
      userId,
      name: 'Long-Term Retirement Corpus',
      targetMinor: retirementTargetMinor,
      currentMinor: Math.max(
        0,
        snapshotHistoryPoints[snapshotHistoryPoints.length - 1]?.investmentsMinor ?? 0,
      ),
      currency: profile.currency,
      deadline: addMonthsUtc(now, 240),
      linkedAccountId: null,
      monthlyContributionMinor: toMinor(
        profile.holdings.reduce((sum, h) => sum + h.monthlySipMajor, 0) * 1.4,
      ),
      status: 'active',
      notes: 'Compounding across equity index, hybrid, and fixed-income allocations',
      aiPlan: null,
      isDemo: false,
      deletedAt: null,
    },
    {
      userId,
      name: 'Annual Family Vacation',
      targetMinor: toMinor(profile.annualTravelBudgetMajor * latestInflation),
      currentMinor: toMinor(profile.annualTravelBudgetMajor * latestInflation * 0.62),
      currency: profile.currency,
      deadline: addMonthsUtc(now, 6),
      linkedAccountId: savingsIdStr,
      monthlyContributionMinor: toMinor((profile.annualTravelBudgetMajor * latestInflation) / 12),
      status: 'active',
      notes: 'Pre-funded travel budget to avoid credit card carryover',
      aiPlan: null,
      isDemo: false,
      deletedAt: null,
    },
    {
      userId,
      name: 'Home Furnishings Upgrade',
      targetMinor: toMinor(profile.startShoppingMajor * 12),
      currentMinor: toMinor(profile.startShoppingMajor * 12),
      currency: profile.currency,
      deadline: addMonthsUtc(now, -18),
      linkedAccountId: savingsIdStr,
      monthlyContributionMinor: 0,
      status: 'completed',
      notes: 'Completed without taking additional debt',
      aiPlan: null,
      isDemo: false,
      deletedAt: null,
    },
  ];
  await GoalModel.insertMany(goalDocs);

  const latestFlow = monthlyCashflow.get(toMonthKey(lastSlot.start));
  const savingsRatePct =
    latestFlow && latestFlow.income > 0
      ? Math.max(
          0,
          Math.round(((latestFlow.income - latestFlow.expense) / latestFlow.income) * 100),
        )
      : 20;

  await InsightModel.insertMany([
    {
      userId,
      category: 'savings_rate',
      severity: savingsRatePct >= 20 ? 'positive' : 'info',
      title: 'Consistent 10-Year Savings Trajectory',
      summary: `Your current month savings rate stands around ${savingsRatePct}% supported by automated transfers.`,
      what: 'Recurring monthly transfers and SIPs have steadily built both liquid reserves and equity holdings.',
      why: 'Maintaining positive cash flow through salary cycles compounds long-term net worth.',
      actionLabel: 'Review Expenses',
      actionHref: '/expenses',
      source: 'deterministic',
      dismissedAt: null,
      idempotencyKey: `seed-savings-${toMonthKey(lastSlot.start)}`,
      generatedAt: now,
      deletedAt: null,
    },
    {
      userId,
      category: 'high_interest_debt',
      severity: 'info',
      title: 'Active Loan Amortization On Schedule',
      summary: `Your ${profile.activeLoan.label.toLowerCase()} installments are current with zero missed payments.`,
      what: 'Automated monthly EMI payments steadily reduce outstanding principal each year.',
      why: 'Periodic small prepayments can trim years off the remaining loan tenure.',
      actionLabel: 'Inspect Loans',
      actionHref: '/loans',
      source: 'deterministic',
      dismissedAt: null,
      idempotencyKey: `seed-loan-${toMonthKey(lastSlot.start)}`,
      generatedAt: now,
      deletedAt: null,
    },
  ]);

  return {
    email: normalizedEmail,
    role: profile.role ?? 'user',
    currency: profile.currency,
    status: 'seeded',
    dateSpan,
    incomes: incomeDocs.length,
    expenses: expenseDocs.length,
    transfers: transferDocs.length,
    investments: investmentTxDocs.length,
    snapshots: netWorthDocs.length,
  };
}

// ---------------------------------------------------------------------------
// Entrypoint
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    console.error(
      'Error: MONGODB_URI is not set. Run via `npm run seed` (loads .env) or export MONGODB_URI.',
    );
    process.exitCode = 1;
    return;
  }

  console.log(`Connecting to MongoDB (mode: ${FORCE_RESEED ? 'force reseed' : 'idempotent'})...`);
  await mongoose.connect(mongoUri, {
    bufferCommands: false,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8000,
  });

  try {
    const now = new Date();
    const passwordHash = await bcrypt.hash(SHARED_PASSWORD, AUTH_CONFIG.BCRYPT_ROUNDS);
    const seenSnapshotSymbols = new Set<string>();
    const results: SeedSummaryRow[] = [];

    for (const profile of SEED_USERS) {
      const row = await seedSingleUser(profile, passwordHash, now, seenSnapshotSymbols);
      results.push(row);
    }

    console.log('\nSeed Summary (shared password for all seeded accounts: Test@1234):');
    console.table(results);
    console.log(
      'Tip: Re-running `npm run seed` skips existing accounts. Use `npm run seed -- --force` to reset these seeded @yopmail.com accounts.',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Seed script failed:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

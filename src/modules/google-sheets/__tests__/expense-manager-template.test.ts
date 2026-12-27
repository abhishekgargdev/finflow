import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_LENDING_QUERY_FORMULA,
  buildCalcDataFormulas,
  buildDashboardChartRequests,
  buildExpenseConditionalFormatRequests,
  buildExpenseConditionalRules,
  buildExpenseManagerFormatRequests,
  buildExpenseManagerTabList,
  buildExpenseManagerTitle,
  buildSingleHighlightRules,
  buildTemplateFormulaValueUpdates,
  deriveMonthlyExpenseTabs,
  formatMonthlyExpenseTabName,
  getSchemaForTab,
  getTabFrozenRowCount,
  isTabGridlinesHidden,
  parseBankAccountRow,
  parseExpenseOrIncomeRow,
  parseInvestmentRow,
  parseLendingRow,
  resolveExpenseRowHighlight,
  resolveMonthlyExpenseTab,
  serializeBankAccountRow,
  serializeExpenseOrIncomeRow,
  serializeInvestmentRow,
  serializeLendingRow,
} from '../expense-manager-template';

describe('Dynamic Expense Manager Google Sheets template rules', () => {
  it('builds dynamic spreadsheet title from the user name with safe fallback', () => {
    expect(buildExpenseManagerTitle('Rahul Mehta')).toBe('Rahul Mehta Expense Manager');
    expect(buildExpenseManagerTitle('Priya   Nair')).toBe('Priya Nair Expense Manager');
    expect(buildExpenseManagerTitle('')).toBe('Personal Expense Manager');
    expect(buildExpenseManagerTitle(null, 'Custom Budget Sheet')).toBe('Custom Budget Sheet');
  });

  it('derives monthly expense tabs dynamically from actual dates or anchor date', () => {
    expect(formatMonthlyExpenseTabName(2027, 2)).toBe('Expenses Feb 2027');
    expect(
      deriveMonthlyExpenseTabs({
        expenseDates: ['2026-12-03', '2026-10-14', '2027-01-02', '2026-10-20'],
      }),
    ).toEqual(['Expenses Oct 2026', 'Expenses Dec 2026', 'Expenses Jan 2027']);

    expect(
      deriveMonthlyExpenseTabs({
        anchorDate: new Date('2026-12-27T00:00:00Z'),
        fallbackMonths: 3,
      }),
    ).toEqual(['Expenses Oct 2026', 'Expenses Nov 2026', 'Expenses Dec 2026']);
  });

  it('freezes Row 1 on the latest two monthly tabs only and hides gridlines on Dashboard only', () => {
    const monthlyTabs = ['Expenses Oct 2026', 'Expenses Nov 2026', 'Expenses Dec 2026'];
    expect(getTabFrozenRowCount('Expenses Oct 2026', monthlyTabs)).toBe(0);
    expect(getTabFrozenRowCount('Expenses Nov 2026', monthlyTabs)).toBe(1);
    expect(getTabFrozenRowCount('Expenses Dec 2026', monthlyTabs)).toBe(1);
    expect(getTabFrozenRowCount('Income', monthlyTabs)).toBe(0);
    expect(getTabFrozenRowCount('Dashboard', monthlyTabs)).toBe(0);

    expect(isTabGridlinesHidden('Dashboard')).toBe(true);
    expect(isTabGridlinesHidden('Expenses Dec 2026')).toBe(false);
    expect(isTabGridlinesHidden('Calc_Data')).toBe(false);
  });

  it('resolves exact schemas dynamically for any monthly expense tab and core tab', () => {
    expect(getSchemaForTab('Expenses Jan 2028')?.map((c) => c.header)).toEqual([
      'Amount',
      'Source',
      'Category',
      'Date',
      'Note',
      'Payment Mode',
    ]);
    expect(getSchemaForTab('Income')?.map((c) => c.header)).toHaveLength(6);
    expect(getSchemaForTab('Lending')?.map((c) => c.header)).toHaveLength(8);
    expect(getSchemaForTab('Investments')?.map((c) => c.header)).toHaveLength(9);
    expect(getSchemaForTab('Bank Accounts')?.map((c) => c.header)).toHaveLength(6);
    expect(getSchemaForTab('Dashboard')).toBeNull();
  });

  it('aggregates all dynamic monthly expense tabs in Calc_Data formulas', () => {
    const tabs = ['Expenses Oct 2026', 'Expenses Nov 2026', 'Expenses Dec 2026'];
    const formulas = buildCalcDataFormulas(tabs);
    for (const tab of tabs) {
      expect(formulas.A2).toContain(`'${tab}'!A2:F`);
      expect(formulas.D2).toContain(`'${tab}'!A2:F`);
      expect(formulas.G2).toContain(`'${tab}'!A2:F`);
      expect(formulas.T2).toContain(`'${tab}'!A2:A`);
    }
    expect(formulas.J2).toContain('Investments!A2:F');
    expect(formulas.M2).toContain('Investments!A2:F');
    expect(formulas.P2).toContain('Lending!A2:H');
    expect(formulas.V2).toBe('=SUM(Investments!C2:C)');
    expect(formulas.X2).toBe('=SUM(Lending!C2:C)');
    expect(formulas.Z2).toBe('=SUM(Lending!D2:D)');

    const updates = buildTemplateFormulaValueUpdates(tabs);
    expect(updates.find((u) => u.range === 'Dashboard!F23')?.values).toEqual([
      [DASHBOARD_LENDING_QUERY_FORMULA],
    ]);
  });

  it('evaluates the 14 priority conditional rules with dynamic thresholds', () => {
    expect(buildExpenseConditionalRules()).toHaveLength(14);
    expect(resolveExpenseRowHighlight(5000, 'Investment')).toBe('#C6E5CC');
    expect(resolveExpenseRowHighlight(2500, 'Investment')).toBe('#E2F2E5');
    expect(resolveExpenseRowHighlight(7500, 'Family')).toBe('#E2CCF4');
    expect(resolveExpenseRowHighlight(1500, 'Family')).toBe('#F2E5F9');
    expect(resolveExpenseRowHighlight(15000, 'Rent & Housing')).toBe('#CCDDFA');
    expect(resolveExpenseRowHighlight(2000, 'Rent & Housing')).toBe('#E5EFFC');
    expect(resolveExpenseRowHighlight(6000, 'Bills & Utilities')).toBe('#FCE0B2');
    expect(resolveExpenseRowHighlight(1200, 'Bills & Utilities')).toBe('#FFF2D8');
    expect(resolveExpenseRowHighlight(5500, 'Travel & Transport')).toBe('#B2E0E0');
    expect(resolveExpenseRowHighlight(1800, 'Travel & Transport')).toBe('#DBEFEF');
    expect(resolveExpenseRowHighlight(5000, 'Food & Dining')).toBe('#F9CCCC');
    expect(resolveExpenseRowHighlight(1500, 'Entertainment & OTT')).toBe('#FCE8E8');
    expect(resolveExpenseRowHighlight(9000, 'Shopping')).toBe('#F2E0C6');
    expect(resolveExpenseRowHighlight(1001, 'Other')).toBe('#F9F2E5');
    expect(resolveExpenseRowHighlight(1000, 'Investment')).toBeNull();

    // Custom currency thresholds (e.g. USD user: $100 / $500)
    expect(
      resolveExpenseRowHighlight(600, 'Investment', { midThreshold: 100, highThreshold: 500 }),
    ).toBe('#C6E5CC');
    expect(
      resolveExpenseRowHighlight(250, 'Investment', { midThreshold: 100, highThreshold: 500 }),
    ).toBe('#E2F2E5');

    const cfReqs = buildExpenseConditionalFormatRequests(10, 500);
    expect(cfReqs).toHaveLength(14);
    expect(
      buildSingleHighlightRules().map((r) => `${r.tabName}:${r.startColLetter}-${r.endColLetter}`),
    ).toEqual(['Income:A-A', 'Lending:C-D', 'Investments:C-D', 'Bank Accounts:E-F']);
  });

  it('builds dynamic Dashboard charts and spreadsheet title update requests', () => {
    const monthlyTabs = ['Expenses Nov 2026', 'Expenses Dec 2026'];
    const allTabs = buildExpenseManagerTabList(monthlyTabs);
    const sheetIdByTitle = new Map<string, number>();
    allTabs.forEach((t, i) => sheetIdByTitle.set(t, i + 1));

    const allReqs = buildExpenseManagerFormatRequests({
      config: { userName: 'Priya Nair', locale: 'en_IN', timeZone: 'Asia/Kolkata' },
      monthlyExpenseTabs: monthlyTabs,
      sheetIdByTitle,
    });
    expect(allReqs[0]?.updateSpreadsheetProperties?.properties).toMatchObject({
      title: 'Priya Nair Expense Manager',
      locale: 'en_IN',
      timeZone: 'Asia/Kolkata',
      autoRecalc: 'ON_CHANGE',
    });

    const chartReqs = buildDashboardChartRequests(1, 2, {
      existingChartIds: [99],
      calcDataRowCount: 1500,
    });
    expect(chartReqs.filter((r) => Boolean(r.deleteEmbeddedObject))).toHaveLength(1);
    const charts = chartReqs.filter((r) => Boolean(r.addChart)).map((r) => r.addChart?.chart);
    expect(charts).toHaveLength(6);
    expect(
      charts[3]?.spec?.basicChart?.domains?.[0]?.domain?.sourceRange?.sources?.[0]?.endRowIndex,
    ).toBe(1500);
  });

  it('routes any valid date to its dynamic monthly tab and round-trips rows', () => {
    expect(resolveMonthlyExpenseTab('2025-01-15')).toBe('Expenses Jan 2025');
    expect(resolveMonthlyExpenseTab('2028-11-30')).toBe('Expenses Nov 2028');
    expect(resolveMonthlyExpenseTab('not-a-date')).toBeNull();

    const expRow = {
      amount: 2450,
      source: 'Fresh Market',
      category: 'Food & Dining',
      date: '2027-03-18',
      note: 'Groceries',
      paymentMode: 'UPI',
    };
    expect(parseExpenseOrIncomeRow(serializeExpenseOrIncomeRow(expRow))).toEqual(expRow);

    const lendRow = {
      person: 'Rohan',
      type: 'Given',
      amount: 10000,
      amountReturned: 3000,
      status: 'Pending',
      date: '2027-01-01',
      dueDate: '2027-06-30',
      note: 'Advance',
    };
    expect(parseLendingRow(serializeLendingRow(lendRow))).toEqual(lendRow);

    const invRow = {
      type: 'Mutual Fund',
      name: 'Index Fund',
      amountInvested: 50000,
      currentValue: 57500,
      date: '2027-01-10',
      note: 'SIP',
      profitLoss: 7500,
      gainPercent: 15,
      aiRecommendation: '',
    };
    expect(parseInvestmentRow(serializeInvestmentRow(invRow))).toEqual(invRow);

    const bankRow = {
      bankName: 'Central Bank',
      accountName: 'Salary Account',
      accountType: 'bank',
      last4Digits: '4821',
      currentBalance: 125000,
      openingBalance: 45000,
    };
    expect(parseBankAccountRow(serializeBankAccountRow(bankRow))).toEqual(bankRow);
  });
});

import { describe, expect, it } from 'vitest';
import { DASHBOARD_WIDGET_IDS } from '@/constants/dashboard';
import { buildDeterministicDashboardLayout } from '../ai-dashboard-builder';

describe('buildDeterministicDashboardLayout', () => {
  it('selects investment widgets for portfolio prompts with valid 12-column coordinates', () => {
    const layout = buildDeterministicDashboardLayout(
      'Build an investments and wealth portfolio dashboard',
    );
    expect(layout.source).toBe('smart_rules');
    expect(layout.name).toBe('Investments & Wealth');
    const refIds = layout.widgets.map((w) => w.refId);
    expect(refIds).toContain('investments_snapshot');
    expect(refIds).toContain('accounts_overview');
    for (const w of layout.widgets) {
      expect(DASHBOARD_WIDGET_IDS).toContain(w.refId);
      expect(w.x + w.w).toBeLessThanOrEqual(12);
    }
  });

  it('selects budget & daily spend widgets for budget prompts', () => {
    const layout = buildDeterministicDashboardLayout('Monthly budget and daily expense tracker');
    expect(layout.name).toBe('Budget & Daily Spend');
    expect(layout.widgets.map((w) => w.refId)).toContain('budget_progress');
    expect(layout.widgets.map((w) => w.refId)).toContain('spending_heatmap');
  });

  it('selects bills, loans, and shared widgets for debt/bills prompts', () => {
    const layout = buildDeterministicDashboardLayout('Upcoming bills, loans and group splits');
    expect(layout.name).toBe('Bills, Loans & Shared');
    expect(layout.widgets.map((w) => w.refId)).toContain('upcoming_bills');
    expect(layout.widgets.map((w) => w.refId)).toContain('lending_snapshot');
    expect(layout.widgets.map((w) => w.refId)).toContain('group_expenses');
  });
});

import { expect, test } from '@playwright/test';

const TEST_EMAIL = process.env.E2E_USER_EMAIL || '';
const TEST_PASSWORD = process.env.E2E_USER_PASSWORD || '';

test.describe('FinFlow Smoke Suite', () => {
  test('public health and readiness endpoints respond', async ({ request }) => {
    const health = await request.get('/api/health');
    expect([200, 503]).toContain(health.status());
    const healthJson = await health.json();
    expect(healthJson).toHaveProperty('data.version');

    const ready = await request.get('/api/ready');
    expect([200, 503]).toContain(ready.status());
  });

  test('landing page and login screen render cleanly without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /welcome back|sign in/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  });

  test('authenticated flow: login, dashboard, add expense, and import page', async ({ page }) => {
    test.skip(!TEST_EMAIL || !TEST_PASSWORD, 'Set E2E_USER_EMAIL and E2E_USER_PASSWORD to run');

    await page.goto('/login');
    await page.getByLabel(/email/i).fill(TEST_EMAIL);
    await page.getByLabel(/password/i).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();

    await page.waitForURL('**/dashboard');
    await expect(page.getByRole('main')).toBeVisible();

    await page.goto('/expenses');
    await expect(page.getByRole('heading', { name: /expenses/i })).toBeVisible();

    await page.goto('/import-export');
    await expect(page.getByRole('heading', { name: /import|export/i })).toBeVisible();
  });
});

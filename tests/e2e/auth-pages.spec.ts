import { expect, test } from '@playwright/test';

const AUTH_ROUTES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/2fa-challenge',
  '/account-locked',
  '/session-expired',
] as const;

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

test.describe('FinFlow Auth Pages Layout & Flow Verification', () => {
  for (const viewport of VIEWPORTS) {
    test(`all auth pages render without overflow or collapse at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);

      for (const route of AUTH_ROUTES) {
        await page.goto(route);
        await expect(page.locator('main')).toBeVisible();

        const metrics = await page.evaluate(() => {
          const doc = document.documentElement;
          const bodyText = document.body.innerText;
          const brandPanels = Array.from(
            document.querySelectorAll('aside[aria-label="FinFlow workspace preview"]'),
          );
          const visibleBrandPanels = brandPanels.filter((el) => {
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && el.getBoundingClientRect().width > 0;
          });
          const mainEl = document.querySelector('main');
          const formCard = mainEl?.querySelector('form, .glass-elevated');
          const cardRect = formCard?.getBoundingClientRect();

          const h2 = mainEl?.querySelector('h2');
          const h2Rect = h2?.getBoundingClientRect();

          return {
            hasHorizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
            hasTodoVerify: bodyText.includes('TODO-VERIFY'),
            brandPanelCount: brandPanels.length,
            visibleBrandPanelCount: visibleBrandPanels.length,
            cardWidth: cardRect?.width ?? 0,
            headingWidth: h2Rect?.width ?? 0,
          };
        });

        expect(metrics.hasHorizontalOverflow, `${route} horizontal overflow`).toBe(false);
        expect(metrics.hasTodoVerify, `${route} TODO-VERIFY leak`).toBe(false);
        expect(metrics.brandPanelCount, `${route} single brand panel in DOM`).toBe(1);

        if (viewport.width >= 1024) {
          expect(metrics.visibleBrandPanelCount, `${route} desktop brand panel`).toBe(1);
        } else {
          expect(metrics.visibleBrandPanelCount, `${route} mobile hides brand panel`).toBe(0);
        }

        expect(metrics.cardWidth, `${route} card width >= 260px`).toBeGreaterThanOrEqual(260);
        expect(metrics.headingWidth, `${route} heading width >= 200px`).toBeGreaterThanOrEqual(200);
      }
    });
  }

  test('login, reset-password, signup stepper, and 2fa controls interact cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Reset password missing token state
    await page.goto('/reset-password');
    await expect(page.getByText(/missing reset link/i)).toBeVisible();

    // 2. Login input icon containment & label separation
    await page.goto('/login');
    const emailInput = page.getByLabel(/email address/i);
    const submitBtn = page.getByRole('button', { name: /^sign in$/i });
    const emailBox = await emailInput.boundingBox();
    const submitBox = await submitBtn.boundingBox();
    expect(emailBox?.width ?? 0).toBeGreaterThanOrEqual(240);
    expect((submitBox?.y ?? 0) > (emailBox?.y ?? 0) + (emailBox?.height ?? 0)).toBe(true);

    // 3. 2FA OTP paste & backup code toggle
    await page.goto('/2fa-challenge');
    await expect(page.getByLabel('Digit 1 of 6')).toBeVisible();
    await page.getByRole('button', { name: /use a backup recovery code/i }).click();
    await expect(page.getByLabel(/backup recovery code/i)).toBeVisible();

    // 4. Signup 2-step validation gate
    await page.goto('/signup');
    await expect(page.getByText('Step 1 of 2')).toBeVisible();
    await page.getByLabel(/full name/i).fill('Priya Nair');
    await page.getByLabel(/email address/i).fill('priya@example.com');
    await page.getByLabel(/^password/i).fill('StrongPass!2026');
    await page.getByLabel(/confirm password/i).fill('StrongPass!2026');
    await page.getByRole('button', { name: /continue/i }).click();
    await expect(page.getByText('Step 2 of 2')).toBeVisible();
  });
});

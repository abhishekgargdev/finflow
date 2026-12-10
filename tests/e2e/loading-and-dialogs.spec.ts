import { expect, test } from '@playwright/test';

test.describe('Loading System & Mandatory Confirmations', () => {
  test('dev UI states gallery renders skeletons, DataBoundary states, and confirm dialogs', async ({
    page,
  }) => {
    await page.goto('/dev/ui-states');
    await expect(
      page.getByRole('heading', { name: /FinFlow Loading, Feedback & Dialog System/i }),
    ).toBeVisible();

    // Verify DataBoundary transitions cleanly from loading skeleton -> empty -> error -> success
    await expect(page.locator('.skeleton-shimmer').first()).toBeVisible();
    await page.getByRole('button', { name: 'empty', exact: true }).click();
    await expect(page.getByText('No accounts connected yet')).toBeVisible();
    await page.getByRole('button', { name: 'error', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'success', exact: true }).click();
    await expect(page.getByText('HDFC Savings')).toBeVisible();
  });

  test('throttled network displays skeleton shimmer before API payload resolves', async ({
    page,
  }) => {
    await page.route('**/api/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 450));
      await route.continue();
    });

    await page.goto('/dev/ui-states');
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
  });

  test('mandatory confirmation dialogs open as alertdialog and Cancel changes nothing', async ({
    page,
  }) => {
    await page.goto('/dev/ui-states');

    // Standard danger confirmation -> Cancel
    await page.getByRole('button', { name: /useConfirm\(\) Danger/i }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Cancelled')).toBeVisible();

    // TypedConfirmDialog requires exact phrase WIPE before confirm button unlocks
    await page.getByRole('button', { name: /TypedConfirmDialog/i }).click();
    const typedDialog = page.getByRole('alertdialog');
    await expect(typedDialog).toBeVisible();
    const confirmBtn = typedDialog.getByRole('button', { name: /Wipe workspace/i });
    await expect(confirmBtn).toBeDisabled();

    await typedDialog.getByPlaceholder('WIPE').fill('WRONG');
    await expect(confirmBtn).toBeDisabled();

    await typedDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(typedDialog).toBeHidden();
    await expect(page.getByText('Cancelled')).toBeVisible();
  });
});

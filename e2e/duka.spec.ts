import { expect, test } from '@playwright/test';

test.describe('parcours démo', () => {
  test('connexion démo, tableau de bord et vente', async ({ page }) => {
    await page.goto('/');
    const demoButton = page.getByRole('button', { name: /Tester sans compte/i });
    await expect(demoButton).toBeVisible();
    await demoButton.click();
    await page.waitForURL(/\/dashboard/, { timeout: 90_000 });
    await expect(page.getByText(/Ventes du jour/i)).toBeVisible();

    await page.goto('/sales/new');
    const product = page.locator('button:not([disabled])').filter({ hasText: /Ar/ }).first();
    await expect(product).toBeVisible();
    await product.click();
    await page.getByRole('button', { name: /Valider la vente/i }).click();
    await expect(page.getByText(/Vente .* enregistrée/i)).toBeVisible({ timeout: 30_000 });
  });

  test('vente hors ligne puis synchronisation', async ({ page, context }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Tester sans compte/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 90_000 });

    await context.setOffline(true);
    await page.goto('/sales/new');
    const product = page.locator('button:not([disabled])').filter({ hasText: /Ar/ }).first();
    await expect(product).toBeVisible();
    await product.click();
    await page.getByRole('button', { name: /Valider la vente/i }).click();
    await expect(page.getByText(/Vente SYNC-/i)).toBeVisible({ timeout: 30_000 });

    await context.setOffline(false);
    await page.goto('/sales');
    await page.waitForTimeout(25_000);
    await page.reload();
    await expect(page.getByText(/V-0000/).first()).toBeVisible({ timeout: 30_000 });
  });
});

import { test, expect } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD, expectBottomNavHorizontal, signIn } from '../helpers';

test.describe('Signed-in flow', () => {
  test('password sign in, rate a dish, then passport, feed and settings', async ({ page }) => {
    await signIn(page, E2E_EMAIL, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/venues$/);
    await expectBottomNavHorizontal(page);

    // Seeded diner log shows as tried on the menu card.
    await page.goto('/venue/kora-bistro');
    const card = page
      .locator('article')
      .filter({ hasText: 'Paneer Tikka' })
      .filter({ has: page.getByRole('checkbox') })
      .first();
    await expect(card.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');

    await card.getByRole('button', { name: /Note/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Rate and review Paneer Tikka' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '4 stars' }).click();
    await dialog.getByLabel('Personal note').fill('E2E note: smoky and soft.');
    await dialog.getByRole('button', { name: 'Save log' }).click();
    await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();
    await expect(dialog).toHaveCount(0);

    // Passport slot redirects to the signed-in handle.
    await page.goto('/passport');
    await expect(page).toHaveURL(/\/u\/u[a-z0-9]+/);
    await expect(page.getByText('Dishes tried', { exact: true })).toBeVisible();
    await expect(page.getByText('Recent activity')).toBeVisible();
    await expectBottomNavHorizontal(page);

    await page.goto('/feed');
    await expect(page.getByRole('heading', { name: 'Feed' }).first()).toBeVisible();

    // Settings is no longer a nav slot: it opens from the passport page.
    await page.goto('/passport');
    await expect(page).toHaveURL(/\/u\/u[a-z0-9]+/);
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { name: 'Settings' }).first()).toBeVisible();
    await expect(page.getByText('Privacy', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save profile' })).toBeVisible();
  });
});

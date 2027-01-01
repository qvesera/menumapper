import { test, expect } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD, signIn } from '../helpers';

/**
 * Visual baselines (430x932 phone viewport). Regenerate with
 * `npm run test:visual:update` after an intended design change, then look at the
 * diff in the PR. The screens are picked for stable data: seeded menu, static
 * forms, and the empty-table entry.
 */
test.describe('Visual baselines', () => {
  test('discover', async ({ page }) => {
    await page.goto('/venues');
    await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('discover.png');
  });

  test('venue menu', async ({ page }) => {
    await page.goto('/venue/kora-bistro');
    await expect(page.getByRole('heading', { name: 'Kora Bistro' })).toBeVisible();
    await expect(page.getByText('Pune, Maharashtra, Pune')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('venue-menu.png');
  });

  test('venue dish sheet', async ({ page }) => {
    await page.goto('/venue/kora-bistro');
    await page
      .locator('article')
      .filter({ hasText: 'Paneer Tikka' })
      .filter({ has: page.getByRole('checkbox') })
      .first()
      .getByRole('button', { name: '+ Note' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Rate and review Paneer Tikka' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveScreenshot('venue-dish-sheet.png');
  });

  test('login', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('login.png');
  });

  test('table entry', async ({ page }) => {
    await page.goto('/table?venue=kora-bistro');
    await expect(page.getByRole('button', { name: 'Start a table here' })).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('table-entry.png');
  });

  test('settings', async ({ page }) => {
    await signIn(page, E2E_EMAIL, E2E_PASSWORD);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings' }).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('settings.png');
  });
});

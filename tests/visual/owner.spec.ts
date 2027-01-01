import { test, expect } from '@playwright/test';
import { signIn } from '../helpers';

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL ?? 'owner@dishlog.test';
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD ?? 'TestOwner123!';

/** Owner console baselines. Needs `node scripts/seed-owner-fixtures.mjs` for the reports and scans cards. */
test.describe('Owner console visuals', () => {
  test('owner home', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner');
    await expect(page.getByRole('heading', { name: 'Your venues' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('owner-home.png');
  });

  test('overview', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await expect(page.getByText(/Needs attention|Nothing needs your attention/)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('owner-overview.png');
  });

  test('reports', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Reports/ }).click();
    await expect(page.getByRole('heading', { name: 'Diner reports' })).toBeVisible();
    await expect(page.getByText('Wrong price').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('owner-reports.png');
  });

  test('scans', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Scans/ }).click();
    await expect(page.getByText('Burnt Garlic Edamame')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('owner-scans.png');
  });

  test('menu draft', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Menu/ }).click();
    const start = page.getByRole('button', { name: 'Start editing' });
    if ((await start.count()) > 0) await start.click();
    await expect(page.getByRole('heading', { name: 'Draft menu' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('owner-menu.png');
  });

  test('dish sheet', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Menu/ }).click();
    const start = page.getByRole('button', { name: 'Start editing' });
    if ((await start.count()) > 0) await start.click();
    await expect(page.getByRole('heading', { name: 'Draft menu' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).first().click();
    const dish = page.getByRole('dialog', { name: /^Edit / });
    await expect(dish).toBeVisible();
    await expect(dish).toHaveScreenshot('owner-dish-sheet.png');
  });
});

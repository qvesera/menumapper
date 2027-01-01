import { test, expect } from '@playwright/test';
import { expectBottomNavHorizontal } from '../helpers';

test.describe('Shared table entry', () => {
  test('join form renders without a venue', async ({ page }) => {
    await page.goto('/table');
    await expect(page.getByRole('heading', { name: 'Shared table' }).first()).toBeVisible();
    await expectBottomNavHorizontal(page);
    await expect(page.getByLabel('Your name at the table')).toBeVisible();
    await expect(page.getByLabel('Table code')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start a table here' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Join' })).toBeDisabled();
  });

  test('venue context offers starting a table', async ({ page }) => {
    await page.goto('/table?venue=kora-bistro');
    await expect(page.getByRole('heading', { name: 'Table at Kora Bistro' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start a table here' })).toBeEnabled();
  });
});

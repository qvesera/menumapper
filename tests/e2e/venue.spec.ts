import { test, expect } from '@playwright/test';
import { backgroundColor, expectBottomNavHorizontal } from '../helpers';

function dishCard(page: import('@playwright/test').Page, name: string) {
  return page
    .locator('article')
    .filter({ hasText: name })
    .filter({ has: page.getByRole('checkbox') })
    .first();
}

test.describe('Venue menu', () => {
  test('hero, freshness strip, dish card and accent button render', async ({ page }) => {
    await page.goto('/venue/kora-bistro');
    await expect(page.getByRole('heading', { name: 'Kora Bistro' })).toBeVisible();
    await expect(page.getByText('Pune, Maharashtra, Pune')).toHaveCount(0);
    await expectBottomNavHorizontal(page);

    await expect(page.getByRole('button', { name: 'Still accurate?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Changed' })).toBeVisible();

    const addItem = page.getByRole('button', { name: /Add Item/ });
    expect(await backgroundColor(addItem)).toBe('rgb(200, 90, 50)');

    await expect(page.getByText(/\d+ \/ \d+ tried/)).toBeVisible();

    const card = dishCard(page, 'Paneer Tikka');
    await expect(card).toBeVisible();
    await expect(card.getByText('₹320')).toBeVisible();
    await expect(card.getByRole('checkbox')).toBeVisible();
    expect(await backgroundColor(card)).toBe('rgb(255, 255, 255)');
  });

  test('segmented views switch between Menu, Picks and History', async ({ page }) => {
    await page.goto('/venue/kora-bistro');
    await page.getByRole('button', { name: 'Picks', exact: true }).click();
    await expect(page.getByText('Dishes Tried')).toBeVisible();
    await expect(page.getByText('Must Reorder')).toBeVisible();

    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(page.getByText('Your log at this venue')).toBeVisible();

    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByLabel('Search dishes')).toBeVisible();
  });

  test('search, filter chips and the dish sheet work', async ({ page }) => {
    await page.goto('/venue/kora-bistro');

    await page.getByLabel('Search dishes').fill('paneer');
    await expect(page.locator('article').filter({ has: page.getByRole('checkbox') })).toHaveCount(2);

    await page.getByLabel('Search dishes').fill('');
    await page.getByRole('button', { name: /^Non-Veg/ }).click();
    await expect(page.locator('article').filter({ has: page.getByRole('checkbox') })).toHaveCount(2);
    await page.getByRole('button', { name: /^All/ }).click();

    const card = dishCard(page, 'Paneer Tikka');
    await card.getByRole('button', { name: '+ Note' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rate and review Paneer Tikka' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Mark as tried on my checklist')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Save log' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Flag price / discontinued' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('Add Item opens the missing dish sheet from the hero', async ({ page }) => {
    await page.goto('/venue/kora-bistro');
    await page.getByRole('button', { name: /Add Item/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a missing dish' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Dish name')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
});

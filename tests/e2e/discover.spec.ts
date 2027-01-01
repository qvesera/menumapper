import { test, expect } from '@playwright/test';
import {
  backgroundColor,
  expectBottomNavHorizontal,
  expectHorizontalRail,
  expectShell,
  rootToken,
} from '../helpers';

test.describe('Discover', () => {
  test('renders the token-driven theme, a horizontal bottom nav and venue cards', async ({ page }) => {
    await page.goto('/venues');
    await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible();
    await expect(page.getByLabel('Search venues')).toBeVisible();
    await expectShell(page);
    await expectBottomNavHorizontal(page);
    await expect(page.locator('a[href="/venue/kora-bistro"]')).toBeVisible();

    // Theme tokens come from globals.css.
    expect((await rootToken(page, '--accent')).toLowerCase()).toBe('#c85a32');
    expect((await rootToken(page, '--ink')).toLowerCase()).toBe('#231b16');

    // The active chip must be ink on white, not white text on a missing background.
    const allChip = page.getByRole('button', { name: 'All', exact: true });
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');
    expect(await backgroundColor(allChip)).toBe('rgb(35, 27, 22)');
    expect(await allChip.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');

    // The active bottom-nav slot has the accent-soft pill.
    const active = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Discover' });
    await expect(active).toHaveAttribute('aria-current', 'page');
    expect(await backgroundColor(active)).toBe('rgb(249, 235, 228)');

    // The kind rail scrolls sideways only, never up and down.
    await expectHorizontalRail(page.locator('div.no-scrollbar').first());
  });

  test('search and the filter sheet narrow the list', async ({ page }) => {
    await page.goto('/venues');
    await page.getByLabel('Search venues').fill('kora');
    await expect(page.locator('a[href^="/venue/"]')).toHaveCount(1);
    await expect(page.locator('a[href="/venue/kora-bistro"]')).toBeVisible();

    await page.getByLabel('Search venues').fill('');
    await page.getByRole('button', { name: /Filters/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Filter venues' });
    await expect(sheet).toBeVisible();
    const indian = sheet.getByRole('button', { name: 'Indian', exact: true });
    await indian.click();
    await expect(indian).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('a[href="/venue/kora-bistro"]')).toBeVisible();
  });
});

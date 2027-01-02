import { test, expect } from '@playwright/test';
import {
  backgroundColor,
  colorChannels,
  contrastRatio,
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

    // Theme tokens come from globals.css. They are channel form now
    // (`rgb(var(--accent-rgb))`), so compare the channels, not the notation.
    expect(colorChannels(await rootToken(page, '--accent'))).toBe('200,90,50');
    expect(colorChannels(await rootToken(page, '--ink'))).toBe('35,27,22');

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

  test('dark theme: the selected chip stands out from the rail and its text reads', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/venues');
    const allChip = page.getByRole('button', { name: 'All', exact: true });
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');

    const chipBg = await backgroundColor(allChip);
    const chipFg = await allChip.evaluate((el) => getComputedStyle(el).color);
    const railBg = await backgroundColor(page.locator('.app-shell').first());

    // Text on the pill, then the pill against the page: a dark pill on a dark
    // page was the regression (selected state invisible).
    expect(contrastRatio(chipFg, chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(chipBg, railBg)).toBeGreaterThanOrEqual(3);

    // An unselected chip stays legible too, and is clearly not the selected one.
    const otherChip = page.getByRole('button', { name: 'Restaurant', exact: true });
    const otherBg = await backgroundColor(otherChip);
    expect(contrastRatio(otherBg, railBg)).toBeLessThan(contrastRatio(chipBg, railBg));
  });

  test('revisiting a tab renders from cache instead of refetching it', async ({ page }) => {
    await page.goto('/venues');
    const navigations: string[] = [];
    page.on('request', (request) => {
      if (!request.url().includes('_rsc=')) return;
      const headers = request.headers();
      // Prefetches (which Next fires for links in view) are not navigations.
      if (headers['next-router-prefetch'] || headers['next-router-segment-prefetch']) return;
      navigations.push(new URL(request.url()).pathname);
    });

    const nav = page.getByRole('navigation', { name: 'Primary' });
    const legs: { label: string; url: string }[] = [
      { label: 'Table', url: '**/table' },
      { label: 'Discover', url: '**/venues' },
    ];
    // The first round trip populates the client cache (staleTimes.dynamic in
    // next.config.js). After that a switch must not hit the server at all.
    for (const leg of legs) {
      await nav.getByRole('link', { name: leg.label }).click();
      await page.waitForURL(leg.url);
      await page.waitForLoadState('networkidle');
    }

    const before = navigations.length;
    for (const leg of legs) {
      await nav.getByRole('link', { name: leg.label }).click();
      await page.waitForURL(leg.url);
      await page.waitForLoadState('networkidle');
    }

    expect(navigations.length, `cached tab switches fetched: ${navigations.join(', ')}`).toBe(before);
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

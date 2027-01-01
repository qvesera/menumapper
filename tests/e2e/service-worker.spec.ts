import { test, expect } from '@playwright/test';
import { backgroundColor, expectBottomNavHorizontal } from '../helpers';

test.describe('Service worker', () => {
  test('does not pin stale assets across reloads', async ({ page }) => {
    await page.goto('/venues');
    const active = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000)),
      ]);
      return Boolean(registration);
    });
    expect(active, 'worker registered and active').toBe(true);

    // Under the worker, reloads must still receive the styled document.
    await page.reload();
    await page.reload();
    await expectBottomNavHorizontal(page);
    const chip = page.getByRole('button', { name: 'All', exact: true });
    expect(await backgroundColor(chip)).toBe('rgb(35, 27, 22)');

    // The old cache version is gone, and the worker controls the page.
    const cacheNames = await page.evaluate(() => caches.keys());
    expect(cacheNames).not.toContain('dishlog-v2');
    expect(cacheNames).toContain('dishlog-v3');
    expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  });
});

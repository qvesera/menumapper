import { expect, type Page } from '@playwright/test';

/** Seeded by `npm run seed:test-users` (see README). */
export const E2E_EMAIL = process.env.E2E_EMAIL ?? 'diner@dishlog.test';
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? 'TestDiner123!';

/** The phone column: never wider than the 440px shell. */
export async function expectShell(page: Page) {
  const shell = page.locator('.app-shell').first();
  await expect(shell).toBeVisible();
  const box = await shell.boundingBox();
  expect(box, 'app shell bounding box').not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(441);
}

/**
 * The five bottom-nav slots must sit on one row, left to right. This is the
 * check that catches a stylesheet missing `grid-cols-5`, which stacks them.
 */
export async function expectBottomNavHorizontal(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await expect(nav).toBeVisible();
  const links = nav.getByRole('link');
  await expect(links).toHaveCount(5);
  const boxes = [];
  for (let i = 0; i < 5; i += 1) {
    const box = await links.nth(i).boundingBox();
    expect(box, `nav slot ${i} has a box`).not.toBeNull();
    boxes.push(box!);
  }
  for (const box of boxes) {
    expect(Math.abs(box.y - boxes[0].y), 'nav slots share one row').toBeLessThanOrEqual(2);
  }
  for (let i = 1; i < boxes.length; i += 1) {
    expect(boxes[i].x, 'nav slots advance left to right').toBeGreaterThan(boxes[i - 1].x);
  }
  // The bar itself is pinned to the bottom of the viewport.
  const navBox = await nav.boundingBox();
  expect(navBox).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(navBox!.y + navBox!.height).toBeGreaterThan(viewport.height - 4);
  expect(navBox!.height).toBeLessThan(140);
}

/**
 * A chip rail scrolls sideways only. Catches the row whose content is taller
 * than its box (a chip's 44px tap target, or wrapping children), which turns a
 * sideways swipe into a vertical pan and shows a vertical scrollbar.
 */
export async function expectHorizontalRail(locator: import('@playwright/test').Locator) {
  const metrics = await locator.evaluate((el) => ({
    clientHeight: el.clientHeight,
    scrollHeight: el.scrollHeight,
    clientWidth: el.clientWidth,
    scrollWidth: el.scrollWidth,
    overflowY: getComputedStyle(el).overflowY,
  }));
  expect(metrics.overflowY, 'rail hides vertical overflow').toBe('hidden');
  expect(metrics.scrollHeight, 'rail content fits its height').toBeLessThanOrEqual(metrics.clientHeight);
  expect(metrics.scrollWidth, 'rail scrolls horizontally').toBeGreaterThan(metrics.clientWidth);
}

/** Reads a CSS custom property from :root (proves globals.css is loaded). */
export async function rootToken(page: Page, name: string): Promise<string> {
  return page.evaluate(
    (token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim(),
    name
  );
}

/** Computed background colour of an element, normalised to rgb(...). */
export async function backgroundColor(locator: import('@playwright/test').Locator): Promise<string> {
  return locator.evaluate((el) => getComputedStyle(el).backgroundColor);
}

export async function signIn(page: Page, email = E2E_EMAIL, password = E2E_PASSWORD) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Password/ }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in with password' }).click();
  await page.waitForURL('**/venues');
}

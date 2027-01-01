import { test, expect } from '@playwright/test';
import { signIn } from '../helpers';

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL ?? 'owner@dishlog.test';
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD ?? 'TestOwner123!';

test.describe('Owner console', () => {
  test('owner home lists the venue and opens the console', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner');
    await expect(page.getByRole('heading', { name: 'Your venues' })).toBeVisible();
    const venueLink = page.locator('a[href="/owner/kora-bistro"]');
    await expect(venueLink).toBeVisible();
    await expect(venueLink.getByText('owner')).toBeVisible();
    await venueLink.click();
    await expect(page).toHaveURL(/\/owner\/kora-bistro$/);
    await expect(page.getByRole('heading', { name: 'Kora Bistro' })).toBeVisible();
  });

  test('overview leads with what needs attention and jumps to the right tab', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await expect(page.getByText('Needs attention')).toBeVisible();
    await expect(page.getByRole('link', { name: 'View public page' })).toHaveAttribute(
      'href',
      '/venue/kora-bistro'
    );

    await page.getByRole('button', { name: 'Review reports' }).click();
    await expect(page.getByRole('heading', { name: 'Diner reports' })).toBeVisible();

    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await page.getByRole('button', { name: 'Open scans' }).click();
    await expect(page.getByRole('heading', { name: 'Scans' })).toBeVisible();

    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await page.getByRole('button', { name: /Review draft|Open menu|Set up menu/ }).click();
    await expect(page.getByRole('button', { name: /^Menu/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('reports inbox filters and opens the resolve sheet', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Reports/ }).click();
    await expect(page.getByRole('heading', { name: 'Diner reports' })).toBeVisible();
    await expect(page.getByText('Wrong price').first()).toBeVisible();

    await page.getByRole('button', { name: /^Closed/ }).click();
    await expect(page.getByText('resolved', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: /^Open/ }).click();
    await page.getByRole('button', { name: 'Resolve' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Resolve report' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Note for your records (optional)')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('scans inbox shows the seeded review and the request sheet opens', async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Scans/ }).click();
    await expect(page.getByRole('heading', { name: 'Scans' })).toBeVisible();
    await expect(page.getByText(/Needs review \(/)).toBeVisible();
    await expect(page.getByText('Burnt Garlic Edamame')).toBeVisible();

    await page.getByRole('button', { name: 'Request a scan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Request a scan' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('What are we looking at? (optional)')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('menu editor uses sheets, not native dialogs', async ({ page }) => {
    const nativeDialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      nativeDialogs.push(dialog.message());
      await dialog.dismiss();
    });

    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto('/owner/kora-bistro');
    await page.getByRole('button', { name: /^Menu/ }).click();

    const start = page.getByRole('button', { name: 'Start editing' });
    if ((await start.count()) > 0) await start.click();
    await expect(page.getByRole('heading', { name: 'Draft menu' })).toBeVisible();

    // Publish confirm is a sheet, and cancelling does not publish.
    await page.getByRole('button', { name: 'Publish draft' }).click();
    const publish = page.getByRole('dialog', { name: 'Publish draft' });
    await expect(publish).toBeVisible();
    await expect(publish.getByText('Publish this draft?')).toBeVisible();
    await publish.getByRole('button', { name: 'Cancel' }).click();
    await expect(publish).toHaveCount(0);

    // Editing a dish opens a labelled sheet with a real switch.
    await page.getByRole('button', { name: 'Edit' }).first().click();
    const dish = page.getByRole('dialog', { name: /^Edit / });
    await expect(dish).toBeVisible();
    await expect(dish.getByLabel('Name')).toBeVisible();
    await expect(dish.getByLabel('Price (₹)')).toBeVisible();
    await expect(dish.getByLabel('Description (optional)')).toBeVisible();
    await expect(dish.getByRole('switch')).toBeVisible();
    await dish.getByRole('button', { name: 'Cancel' }).click();
    await expect(dish).toHaveCount(0);

    expect(nativeDialogs).toEqual([]);
  });
});

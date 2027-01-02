import { test, expect } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD, signIn } from '../helpers';

test.describe('Discover people search', () => {
  test('a guest is asked to sign in and gets no directory', async ({ page }) => {
    await page.goto('/venues');
    const search = page.getByLabel('Find people by username');
    await expect(search).toBeVisible();
    await search.fill('test');
    await expect(page.getByText('to find and follow people by username')).toBeVisible();
    await expect(page.getByRole('list', { name: 'People' })).toHaveCount(0);
  });

  test('a signed-in diner finds a handle and a miss says so', async ({ page }) => {
    await signIn(page, E2E_EMAIL, E2E_PASSWORD);
    await page.goto('/passport', { waitUntil: 'networkidle' });
    const ownHandle = new URL(page.url()).pathname.split('/').pop() ?? '';
    expect(ownHandle).not.toBe('');

    await page.goto('/venues');
    const search = page.getByLabel('Find people by username');

    // The exact handle is the path that also reaches private profiles.
    await search.fill(ownHandle);
    await expect(page.getByRole('list', { name: 'People' }).getByText(`@${ownHandle}`)).toBeVisible();

    await search.fill('zzzz_no_such_handle');
    await expect(page.getByText(/No one matches/)).toBeVisible();
  });
});

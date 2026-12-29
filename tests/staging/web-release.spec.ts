import { expect, test, type Page } from '@playwright/test';
import { readEntryPath } from '../../scripts/check-web-release.mjs';

/** Pages caught between two releases. None of these tests signs in. */

/** Answers the first `times` requests for the main file as a server without that release does. */
async function loseMainFile(page: Page, times = Infinity) {
  const entry = readEntryPath(await (await page.request.get('/')).text());
  const lost = { count: 0 };
  await page.route(`**${entry}`, (route) => {
    if (lost.count >= times) return route.continue();
    lost.count += 1;
    return route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html>' });
  });
  return lost;
}

const reloadButton = (page: Page) => page.getByRole('button', { name: 'Tải lại', exact: true });

test('a page that misses its main file once opens by itself', async ({ page }) => {
  const lost = await loseMainFile(page, 1);
  await page.goto('/sign-in');

  await expect(page.locator('#email')).toBeVisible();
  expect(lost.count).toBe(1);
});

test('a page that never gets its main file stops reloading and shows a button', async ({ page }) => {
  const lost = await loseMainFile(page);
  await page.goto('/sign-in');

  await expect(reloadButton(page)).toBeVisible();
  expect(lost.count).toBe(4);

  await page.unrouteAll();
  await reloadButton(page).click();
  await expect(page.locator('#email')).toBeVisible();
});

test('a password reset link still works after its page missed the main file', async ({ page }) => {
  await loseMainFile(page, 1);
  await page.goto('/reset-password?token=not-a-real-token');

  // The form is only shown when the page has the token.
  await expect(page.locator('#new-password')).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
});

test('a password reset link still works after its page missed a later file', async ({ page }) => {
  let lost = 0;
  await page.route('**/assets/reset-password-*.js', (route) => {
    lost += 1;
    return lost === 1 ? route.fulfill({ status: 404, contentType: 'text/html', body: '' }) : route.continue();
  });
  await page.goto('/reset-password?token=not-a-real-token');

  await expect(page.locator('#new-password')).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
  expect(lost).toBeGreaterThan(1);
});

test('a missing file answers 404, not a page', async ({ request }) => {
  expect((await request.get('/assets/not-in-any-release.js')).status()).toBe(404);
  expect((await request.get('/sign-in')).status()).toBe(200);
});

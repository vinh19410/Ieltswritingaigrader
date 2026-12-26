import { expect, type Page } from '@playwright/test';

/** A published Task 2 question whose writing guide and collocations are already saved in the Staging D1. */
export const QUESTION = {
  id: '6a16a00148e1713b2ca37807',
  title: 'Zoos: Cruel or Useful?',
  prompt: 'Some people think that zoos are cruel and should be closed down.',
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}.`);
  return value;
}

/** Signs in through the form, and skips the onboarding that a new account gets first. */
export async function signIn(page: Page) {
  await page.goto('/sign-in');
  await page.locator('#email').fill(requireEnv('E2E_USER_EMAIL').trim());
  await page.locator('#password').fill(requireEnv('E2E_USER_PASSWORD'));

  const signInAnswer = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/sign-in/email') && response.request().method() === 'POST',
  );
  const onboardingAnswer = page.waitForResponse(
    (response) => response.url().endsWith('/onboarding/status') && response.request().method() === 'GET',
  );
  // Without this, a refused sign-in would also report the answer that never came.
  onboardingAnswer.catch(() => undefined);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  expect((await signInAnswer).status(), 'sign-in with E2E_USER_EMAIL and E2E_USER_PASSWORD').toBe(200);
  const onboarding = await onboardingAnswer;
  expect(onboarding.status(), 'GET /onboarding/status').toBe(200);
  if (!((await onboarding.json()) as { completed: boolean }).completed) {
    await page.getByRole('button', { name: 'Bỏ qua' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Kho đề', level: 1 })).toBeVisible();
}

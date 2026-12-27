import { expect, test, type Response } from '@playwright/test';
import { QUESTION, signIn } from './helpers';

const ESSAY = {
  Introduction:
    'Some people believe that zoos treat animals cruelly and ought to be shut down, while others argue that they play a valuable role in protecting endangered species. Although I accept that poorly managed zoos cause suffering, I believe that well-run institutions do more good than harm.',
  'Body 1':
    'On the one hand, critics of zoos raise serious concerns about animal welfare. Many creatures are kept in small enclosures that look nothing like their natural habitat, and this can lead to stress and unusual behaviour. Elephants, for example, walk long distances every day in the wild, but in captivity they often have only a small area in which to move. In addition, some zoos appear to value profit more than the health of their animals.',
  'Body 2':
    'On the other hand, modern zoos make an important contribution to conservation. Breeding programmes have saved several species that had almost disappeared, and some of these animals have later been released into the wild. Zoos also educate the public, because children who see a rare animal in real life are more likely to care about its future. Furthermore, the money from tickets is frequently spent on research and on protecting natural habitats.',
  Conclusion:
    'In conclusion, while the living conditions in some zoos are unacceptable, I am convinced that responsible zoos are useful for protecting wildlife. Governments should therefore set strict standards for them instead of closing all of them down.',
};

const GRADING_TIMEOUT_MS = 240_000; // how long the web app itself waits for a result

test('signs in, stays signed in after a reload, and signs out', async ({ page }) => {
  await signIn(page);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Kho đề', level: 1 })).toBeVisible();

  await page.locator('[data-slot="sidebar-footer"] button[aria-haspopup="menu"]').click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/sign-in/);

  await page.goto('/questions');
  await expect(page).toHaveURL(/\/sign-in/);
});

test('lists the question bank and opens a question with its own guide and collocations', async ({ page }) => {
  // The list falls back to built-in questions when the API fails, so check the answer itself.
  // Do not reload in between: the browser drops the answers of the page it leaves.
  const [answer] = await Promise.all([
    page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/writing-questions' && response.request().method() === 'GET',
    ),
    signIn(page),
  ]);
  expect(answer.status(), 'GET /writing-questions').toBe(200);
  const { items } = (await answer.json()) as { items: { title: string }[] };
  expect(items.length).toBeGreaterThan(0);
  await expect(page.getByText(items[0].title, { exact: true }).first()).toBeVisible();

  await page.goto(`/submit/${QUESTION.id}`);
  await expect(page.getByText(QUESTION.prompt).first()).toBeVisible();
  // This badge is only shown for content written for this question, not for the general advice.
  for (const column of ['Đề và dàn ý', 'Collocation']) {
    await expect(page.getByLabel(column, { exact: true }).getByText('Theo đề bài', { exact: true })).toBeVisible();
  }
});

test('grades a Task 2 essay and keeps the result', async ({ page }) => {
  test.setTimeout(GRADING_TIMEOUT_MS + 90_000);
  await signIn(page);
  await page.goto(`/submit/${QUESTION.id}`);

  const sections = page.locator('main textarea');
  await expect(sections).toHaveCount(Object.keys(ESSAY).length);
  for (const [index, text] of Object.values(ESSAY).entries()) await sections.nth(index).fill(text);

  const submitAnswer = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/grading' && response.request().method() === 'POST',
  );
  let lastJob: Response | undefined;
  page.on('response', (response) => {
    if (new URL(response.url()).pathname.startsWith('/grading/jobs/') && response.ok()) lastJob = response;
  });
  await page.getByRole('button', { name: 'Chấm điểm', exact: true }).click();
  expect((await submitAnswer).status(), 'POST /grading (429 means the daily limit is used up)').toBe(202);

  await expect(page).toHaveURL(/\/results$/, { timeout: GRADING_TIMEOUT_MS });
  const overallBand = page.getByRole('img', { name: /^Band tổng \d\.\d trên 9$/ });
  await expect(overallBand).toBeVisible();
  await expect(page.getByRole('button', { name: /^(TR|CC|LR|GRA) .+: band \d\.\d/ })).toHaveCount(4);
  const band = await overallBand.getAttribute('aria-label');

  const job = (await lastJob?.json()) as { result?: { submissionId?: string } } | undefined;
  const submissionId = job?.result?.submissionId;
  expect(submissionId, 'submissionId in the finished grading job').toBeTruthy();
  await page.goto(`/submissions/${submissionId}`);
  await expect(page.getByRole('img', { name: band ?? '' })).toBeVisible();
});

import { expect, test, type Page } from '@playwright/test';
import { MOCK_TASK2_QUESTION } from './helpers/full-test-mock-routes';
import { installUiMocks, TASK2_ESSAY, TASK2_SECTIONS } from './helpers/ui-redesign-mock-routes';

const ROOM = `/submit/${MOCK_TASK2_QUESTION.id}`;

test.use({ viewport: { width: 1180, height: 820 }, locale: 'vi-VN' });

const editors = (page: Page) => page.locator('main textarea');
const texts = (page: Page) =>
  editors(page).evaluateAll((all) => all.map((box) => (box as HTMLTextAreaElement).value));
const choose = (page: Page, name: 'Từng phần' | 'Tự do') => page.getByRole('radiogroup', { name: 'Cách viết bài' }).getByRole('radio', { name }).click();

test.beforeEach(async ({ page }) => {
  await installUiMocks(page);
  await page.goto(ROOM);
  await expect(editors(page)).toHaveCount(4);
});

test('an essay moves between separate parts and one free box without losing a word', async ({ page }) => {
  for (const [index, text] of TASK2_SECTIONS.entries()) await editors(page).nth(index).fill(text);

  await choose(page, 'Tự do');
  await expect(editors(page)).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Bài viết của bạn' })).toHaveValue(TASK2_ESSAY);

  await editors(page).press('ControlOrMeta+End');
  await editors(page).pressSequentially('\n\nOne more thought.');
  await choose(page, 'Từng phần');
  expect(await texts(page)).toEqual([
    TASK2_SECTIONS[0],
    TASK2_SECTIONS[1],
    `${TASK2_SECTIONS[2]}\n\n${TASK2_SECTIONS[3]}`,
    'One more thought.',
  ]);
});

test('the choice survives a reload and a look at the model answer', async ({ page }) => {
  await choose(page, 'Tự do');
  await page.reload();
  await expect(editors(page)).toHaveCount(1);

  await editors(page).fill('My own text.');
  await page.getByRole('switch', { name: 'Bài mẫu' }).click();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByText('Mở bài', { exact: true })).toBeVisible();
  await page.getByRole('switch', { name: 'Bài mẫu' }).click();
  await expect(editors(page)).toHaveCount(1);
  await expect(editors(page)).toHaveValue('My own text.');
});

test('a free essay is graded as written and opens the same way for a revision', async ({ page }) => {
  await choose(page, 'Tự do');
  await editors(page).fill(TASK2_ESSAY);
  const request = page.waitForRequest((sent) => sent.method() === 'POST' && new URL(sent.url()).pathname === '/grading');
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  expect((await request).postDataJSON().essay.content).toBe(TASK2_ESSAY);

  await expect(page).toHaveURL(/\/results$/);
  await page.getByRole('button', { name: 'Viết lại' }).first().click();
  await expect(editors(page)).toHaveCount(1);
  await expect(editors(page)).toHaveValue(TASK2_ESSAY);
});

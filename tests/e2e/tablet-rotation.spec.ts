import { expect, test, type Page } from '@playwright/test';
import { MOCK_TASK2_QUESTION } from './helpers/full-test-mock-routes';
import { FIXED_NOW, installUiMocks, TASK2_SECTIONS } from './helpers/ui-redesign-mock-routes';

const LANDSCAPE = { width: 1180, height: 820 };
const PORTRAIT = { width: 820, height: 1180 };
const ROOM = `/submit/${MOCK_TASK2_QUESTION.id}`;
const NOTICE = 'Xoay ngang máy tính bảng để viết';

test.use({ viewport: LANDSCAPE, hasTouch: true, isMobile: true, locale: 'vi-VN' });

const notice = (page: Page) => page.getByRole('heading', { name: NOTICE });
const editors = (page: Page) => page.locator('main textarea');

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await installUiMocks(page);
});

test('turning a tablet and back keeps the essay and the clock', async ({ page }) => {
  await page.goto(ROOM);
  await expect(editors(page)).toHaveCount(TASK2_SECTIONS.length);
  for (const [index, text] of TASK2_SECTIONS.entries()) await editors(page).nth(index).fill(text);

  await page.setViewportSize(PORTRAIT);
  await expect(notice(page)).toBeVisible();
  await expect(page.getByText('Bài bạn đang viết vẫn còn đây.')).toBeVisible();
  await expect(editors(page).first()).toBeHidden();
  await page.clock.runFor(10 * 60 * 1000);

  await page.setViewportSize(LANDSCAPE);
  await expect(notice(page)).toBeHidden();
  await expect(editors(page).first()).toBeVisible();
  expect(await editors(page).evaluateAll((all) => all.map((box) => (box as HTMLTextAreaElement).value))).toEqual(TASK2_SECTIONS);
  // Ten of the forty minutes went by behind the notice.
  await expect(page.getByRole('timer')).toContainText(/^(30:00|29:\d\d)/);
});

test('a room opened upright starts its clock only once the tablet is turned', async ({ page }) => {
  await page.setViewportSize(PORTRAIT);
  await page.goto(ROOM);
  await expect(notice(page)).toBeVisible();
  await expect(editors(page)).toHaveCount(0);
  await page.clock.runFor(10 * 60 * 1000);

  await page.setViewportSize(LANDSCAPE);
  await expect(page.getByRole('timer')).toContainText(/^(40:00|39:\d\d)/);
});

test('turning a tablet during a Full Test returns to the same task and essay', async ({ page }) => {
  await page.goto('/questions?tab=full-test');
  const start = page.getByRole('button', { name: /Bắt đầu Full Test/i });
  await start.first().click();
  await expect(page.getByText('Xác nhận đề thi')).toBeVisible();
  await start.first().click();
  await expect(page).toHaveURL(/\/full-test$/);
  await page.getByRole('button', { name: 'Task 2' }).click();
  await editors(page).fill('My second essay');
  const heading = await page.locator('main h1').innerText();

  await page.setViewportSize(PORTRAIT);
  await expect(notice(page)).toBeVisible();

  await page.setViewportSize(LANDSCAPE);
  await expect(page.locator('main h1')).toHaveText(heading);
  await expect(editors(page)).toHaveValue('My second essay');
});

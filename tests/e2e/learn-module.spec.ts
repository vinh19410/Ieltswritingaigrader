import { expect, test, type Page } from '@playwright/test';
import { LEARN_LESSON_ITEMS, LEARN_PARAPHRASE_PROMPTS, type LearnLessonId } from '../../packages/contracts/dist/index.js';
import { LESSONS } from '../../apps/web/src/app/learn/content/lessons';
import { SENTENCES, solveStep } from './helpers/learn-lesson-solver';
import { BETTER_DRAFT, EMPTY_MODULE, installLearnMocks, mockDraft, ROUGH_DRAFT, type MockModule } from './helpers/learn-mock-routes';

const SCREENS = [
  { name: 'phone', size: { width: 390, height: 844 }, theme: 'light' },
  { name: 'tablet', size: { width: 820, height: 1180 }, theme: 'dark' },
  { name: 'wide desktop', size: { width: 1440, height: 900 }, theme: 'dark' },
] as const;

// Hidden by default: set the flag for both the web server and this command to test the course.
test.skip(process.env.VITE_LEARN_ENABLED !== 'true', 'The writing course is hidden without VITE_LEARN_ENABLED=true');

async function expectNoSidewaysScroll(page: Page, where: string) {
  const overflow = await page.evaluate(() =>
    Math.max(...[document.documentElement, ...document.querySelectorAll('main')].map((el) => el.scrollWidth - el.clientWidth)));
  expect(overflow, where).toBeLessThanOrEqual(0);
}

async function playLesson(page: Page, lessonId: LearnLessonId) {
  for (const [i, step] of LESSONS[lessonId].steps.entries()) {
    await expectNoSidewaysScroll(page, `${lessonId}, step ${i + 1} (${step.kind})`);
    await solveStep(page, step, lessonId);
  }
}

async function writeDraft(page: Page, draftNo: number, text: string) {
  await page.getByLabel('Bài viết của bạn').fill(text);
  await page.getByRole('button', { name: `Chấm Draft ${draftNo}` }).click();
}

const lessonsDone = (...lessonIds: LearnLessonId[]): Pick<MockModule, 'lessons' | 'answers'> => ({
  lessons: lessonIds.map((lessonId) => ({ lessonId, completedAt: '2026-12-29T02:00:00.000Z', sentence: SENTENCES[lessonId]! })),
  answers: Object.fromEntries(lessonIds.flatMap((lessonId) => LEARN_LESSON_ITEMS[lessonId].map((itemId) => [itemId, true]))),
});

test.describe('learn module', () => {
  test('goes from the Beta menu item through all lessons and tasks to an open gate', async ({ page }) => {
    test.setTimeout(180_000);
    page.setDefaultTimeout(10_000);
    const module = await installLearnMocks(page);
    await page.goto('/questions');
    const menuItem = page.getByRole('navigation').getByRole('button', { name: 'Học viết' });
    await expect(menuItem).toContainText('Beta');
    await menuItem.click();
    await expect(page.getByRole('heading', { level: 1, name: /Module 1/ })).toBeVisible();

    await page.getByRole('main').getByRole('link', { name: 'Vào Bài 1.1' }).click();
    for (const lessonId of ['1.1', '1.2', '1.3', '1.4'] as const) {
      await playLesson(page, lessonId);
      await page.getByRole('link', { name: /^Vào / }).click();
    }

    for (const [i, prompt] of LEARN_PARAPHRASE_PROMPTS.entries()) await page.getByLabel(prompt).fill(`Paraphrase number ${i + 1}.`);
    await writeDraft(page, 1, ROUGH_DRAFT);
    await expect(page.getByRole('heading', { name: 'Draft 1 được Band 5.5' })).toBeVisible();
    await page.getByRole('button', { name: 'Sửa thành Draft 2' }).click();
    await writeDraft(page, 2, BETTER_DRAFT);
    await expect(page.getByRole('heading', { name: 'Lên 1.0 band, giờ là Band 6.5' })).toBeVisible();

    await page.getByRole('link', { name: 'Vào Bài 1.5' }).click();
    await playLesson(page, '1.5');
    await page.getByRole('link', { name: 'Vào Bài 1.6' }).click();
    await playLesson(page, '1.6');
    await page.getByRole('link', { name: 'Vào Bài chấm 2' }).click();
    await writeDraft(page, 1, ROUGH_DRAFT);
    await page.getByRole('button', { name: 'Sửa thành Draft 2' }).click();
    await writeDraft(page, 2, BETTER_DRAFT);
    await page.getByRole('link', { name: 'Về trang module' }).click();

    await expect(page.getByRole('heading', { name: 'Cửa sang Module 2 đã mở' })).toBeVisible();
    await expect(page.getByText(SENTENCES['1.6']!)).toBeVisible();
    // Every question was answered right the first time, so all of them must have reached the API.
    expect(Object.keys(module.answers).sort()).toEqual(Object.values(LEARN_LESSON_ITEMS).flat().sort());
    expect(Object.values(module.answers).every(Boolean)).toBe(true);
  });

  for (const { name, size, theme } of SCREENS) test(`fits a ${name} at every step, and shows Beta in the menu`, async ({ page }) => {
    test.setTimeout(180_000);
    page.setDefaultTimeout(10_000);
    await page.setViewportSize(size);
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    await installLearnMocks(page, { ...lessonsDone('1.1', '1.2', '1.3', '1.4', '1.5'), drafts: [mockDraft('c1', 1, ROUGH_DRAFT, ['a', 'b', 'c', 'd', 'e']), mockDraft('c1', 2, BETTER_DRAFT, ['a', 'b', 'c', 'd', 'e'])] });
    for (const path of ['/learn', '/learn?view=course', '/learn/task/c1']) {
      await page.goto(path);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 }).or(page.getByRole('heading', { level: 1 })).first()).toBeVisible();
      await expectNoSidewaysScroll(page, path);
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/);
    }
    for (const lessonId of ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'] as const) {
      await page.goto(`/learn/lesson/${lessonId}`);
      await playLesson(page, lessonId);
    }
    await page.goto('/learn');
    if (name === 'phone') {
      await page.getByRole('button', { name: 'Đóng mở menu' }).first().click();
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Học viết' })).toContainText('Beta');
    } else {
      await expect(page.getByRole('navigation').getByRole('button', { name: 'Học viết' })).toContainText('Beta');
    }
  });

  test('picks a lesson up after a reload and keeps the first answer', async ({ page }) => {
    const module = await installLearnMocks(page);
    await page.goto('/learn/lesson/1.1');
    await page.getByRole('slider').fill('9');
    await page.getByRole('button', { name: 'Chốt' }).click();
    await expect(page.getByText('Cao quá rồi!')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Cao quá rồi!')).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    for (const step of LESSONS['1.1'].steps.slice(1)) await solveStep(page, step, '1.1');
    await expect(page.getByRole('link', { name: 'Vào Bài 1.2' })).toBeVisible();
    expect(module.answers['1.1/bet']).toBe(false);
  });

  test('keeps the lesson when saving fails, and saves it on retry', async ({ page }) => {
    const module = await installLearnMocks(page);
    let isBroken = true;
    await page.route('**/learn/lessons/**', (route) => (isBroken && route.request().method() === 'POST' ? route.abort() : route.fallback()));
    await page.goto('/learn/lesson/1.1');
    for (const step of LESSONS['1.1'].steps.slice(0, -1)) await solveStep(page, step, '1.1');
    await expect(page.getByRole('heading', { name: 'Chưa lưu được bài học' })).toBeVisible();
    isBroken = false;
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Xong Bài 1.1' })).toBeVisible();
    await expect.poll(() => module.lessons.length).toBe(1);
  });

  test('clears an old mistake once the review gets it right, and keeps the keyboard on the question', async ({ page }) => {
    const module = await installLearnMocks(page, lessonsDone('1.1'));
    Object.assign(module.answers, { '1.1/card-1': false, '1.1/pen-3': false });
    await page.goto('/learn/lesson/1.2');
    await page.getByRole('button', { name: 'Ngộ nhận' }).press('Enter');
    await expect(page.getByRole('button', { name: 'Câu tiếp' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('group', { name: '2/2' })).toBeFocused();
    await page.getByRole('button', { name: 'I also like my university library because it is quiet.' }).click();
    await expect(page.getByText('Đúng!')).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    for (const step of LESSONS['1.2'].steps.slice(1)) await solveStep(page, step, '1.2');
    await expect.poll(() => module.answers['1.1/pen-3']).toBe(true);
    expect(module.answers['1.1/card-1']).toBe(true);
  });

  test('keeps what was changed when the connection drops while a draft is being graded', async ({ page }) => {
    const paraphrases = ['a', 'b', 'c', 'd', 'e'];
    const module = await installLearnMocks(page, lessonsDone('1.1', '1.2', '1.3', '1.4'));
    let isOffline = false;
    await page.route('**/learn/**', (route) =>
      isOffline && route.request().resourceType() === 'fetch' ? route.abort() : route.fallback());
    await page.goto('/learn/task/c1');
    for (const [i, prompt] of LEARN_PARAPHRASE_PROMPTS.entries()) await page.getByLabel(prompt).fill(paraphrases[i]!);
    isOffline = true;
    await writeDraft(page, 1, ROUGH_DRAFT);
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByLabel('Bài viết của bạn').fill(BETTER_DRAFT);
    // The first version reached the API and was graded all the same.
    module.drafts.push(mockDraft('c1', 1, ROUGH_DRAFT, paraphrases));
    isOffline = false;
    await page.reload();
    await expect(page.getByRole('button', { name: 'Chấm Draft 2' })).toBeVisible();
    await expect(page.getByLabel('Bài viết của bạn')).toHaveValue(BETTER_DRAFT);
    await page.getByRole('button', { name: 'Xem kết quả Draft 1' }).click();
    await expect(page.getByRole('heading', { name: 'Draft 1 được Band 5.5' })).toBeVisible();
    await page.getByRole('button', { name: 'Sửa thành Draft 2' }).click();
    await expect(page.getByLabel('Bài viết của bạn')).toHaveValue(BETTER_DRAFT);
  });

  test('shows the note of an underlined part of a graded draft, and hides it again', async ({ page }) => {
    const draft = mockDraft('c1', 1, ROUGH_DRAFT, ['a', 'b', 'c', 'd', 'e']);
    await installLearnMocks(page, { ...lessonsDone('1.1', '1.2', '1.3', '1.4'), drafts: [draft] });
    await page.goto('/learn/task/c1');
    const mark = page.getByRole('button', { name: draft.issues[0]!.quote });
    await mark.click();
    await expect(mark).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(draft.praise)).toBeHidden();
    await mark.click();
    await expect(mark).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText(draft.praise)).toBeVisible();
  });

  test('sends anyone who jumps ahead back to the module', async ({ page }) => {
    await installLearnMocks(page);
    for (const path of ['/learn/lesson/1.3', '/learn/task/c2', '/learn/lesson/9.9', '/learn/task/x']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/learn$/);
    }
  });

  test('offers Premium when the gradings run out, and keeps the draft', async ({ page }) => {
    const taskOne = [mockDraft('c1', 1, ROUGH_DRAFT, ['a', 'b', 'c', 'd', 'e'])];
    await installLearnMocks(page, { ...EMPTY_MODULE, ...lessonsDone('1.1', '1.2', '1.3', '1.4'), drafts: taskOne }, 0);
    await page.goto('/learn/task/c1');
    await page.getByRole('button', { name: 'Sửa thành Draft 2' }).click();
    await writeDraft(page, 2, BETTER_DRAFT);
    const dialog = page.getByRole('dialog', { name: 'Hôm nay bạn đã dùng hết lượt chấm' });
    await expect(dialog.getByRole('link', { name: 'Chấm tiếp với Premium' })).toHaveAttribute('href', '/plans');
    await dialog.getByRole('button', { name: 'Để sau' }).click();
    await page.reload();
    await expect(page.getByLabel('Bài viết của bạn')).toHaveValue(BETTER_DRAFT);
  });

  test('waits for a draft that is still being graded', async ({ page }) => {
    const module = await installLearnMocks(page, { ...lessonsDone('1.1', '1.2', '1.3', '1.4'), gradingDraft: { taskId: 'c1', draftNo: 1 } });
    await page.goto('/learn/task/c1');
    await expect(page.getByRole('button', { name: 'Đang chấm…' })).toBeDisabled();
    module.gradingDraft = null;
    module.drafts.push(mockDraft('c1', 1, ROUGH_DRAFT, ['a', 'b', 'c', 'd', 'e']));
    await expect(page.getByRole('heading', { name: 'Draft 1 được Band 5.5' })).toBeVisible();
  });

  test('reminds tomorrow at the hour picked, and takes it back', async ({ page }) => {
    const module = await installLearnMocks(page, { ...lessonsDone('1.1'), reminderAt: '2027-01-01T05:00:00.000Z' });
    await page.goto('/learn');
    const morning = page.getByRole('button', { name: '7 giờ' });
    await morning.click();
    await expect(morning).toHaveAttribute('aria-pressed', 'true');
    expect(new Date(module.reminderAt!).getHours()).toBe(7);
    await morning.click();
    await expect.poll(() => module.reminderAt).toBeNull();
  });
});

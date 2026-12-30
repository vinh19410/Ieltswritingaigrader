import { expect, test, type Page } from '@playwright/test';
import { MOCK_TASK2_QUESTION, SAMPLE_TASK1_ESSAY } from './helpers/full-test-mock-routes';
import {
  FIXED_NOW,
  installUiMocks,
  PREMIUM_SUBSCRIPTION,
  STATES,
  TASK2_ESSAY,
  TASK2_GRADING,
  type MockOverrides,
  type MockReply,
} from './helpers/ui-redesign-mock-routes';

/** What the redesigned screens do after a click, when a request fails or a plan has ended. */
test.use({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', actionTimeout: 15_000 });

const FAILURE: MockReply = { status: 500, body: { message: 'raw server text' } };

async function open(page: Page, path: string, replies: MockOverrides = {}) {
  await page.clock.setFixedTime(FIXED_NOW);
  await installUiMocks(page, replies);
  await page.goto(path);
}

/** Changes what an endpoint answers from now on: the mocks read the reply again on each request. */
function change(reply: MockReply, next: MockReply) {
  for (const key of Object.keys(reply)) delete reply[key as keyof MockReply];
  Object.assign(reply, next);
}

test.describe('plan card on the profile page', () => {
  const UPDATE_FAILED = 'Không lưu được thay đổi. Vui lòng thử lại.';
  const CANCEL_FAILED = 'Không hủy được gói. Vui lòng thử lại.';

  test('shows only the failure of the latest action', async ({ page }) => {
    const update: MockReply = { ...FAILURE };
    const cancel: MockReply = { ...FAILURE };
    await open(page, '/profile', {
      ...STATES.premium,
      'PATCH /subscription': update,
      'POST /subscription/cancel': cancel,
    });
    const renewal = page.getByRole('switch', { name: 'Tự động gia hạn' });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const updateFailed = page.getByText(UPDATE_FAILED);
    const cancelFailed = page.getByText(CANCEL_FAILED);

    await renewal.click();
    await expect(updateFailed).toBeVisible();

    // Starting to cancel is a new action.
    await button('Hủy gói').click();
    await expect(updateFailed).toBeHidden();
    await button('Xác nhận hủy').click();
    await expect(cancelFailed).toBeVisible();

    // Keeping the plan leaves nothing to report.
    await button('Giữ gói').click();
    await expect(cancelFailed).toBeHidden();
    await button('Hủy gói').click();
    await expect(cancelFailed).toBeHidden();

    // A failed renewal change is not reported as a failed cancellation.
    await button('Xác nhận hủy').click();
    await expect(cancelFailed).toBeVisible();
    await renewal.click();
    await expect(updateFailed).toBeVisible();
    await expect(cancelFailed).toBeHidden();

    // Nor does the earlier failure stay while the plan is being cancelled.
    change(cancel, { hang: true });
    await button('Xác nhận hủy').click();
    await expect(button('Đang hủy...')).toBeVisible();
    await expect(updateFailed).toBeHidden();
  });

  test('still reports a cancellation that fails after the member chose to keep the plan', async ({ page }) => {
    await open(page, '/profile', STATES.premium);
    let fail: () => void = () => {};
    await page.route('**/subscription/cancel', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await new Promise<void>((resolve) => { fail = resolve; });
      await route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, json: {} });
    });
    const request = page.waitForRequest((sent) => sent.url().endsWith('/subscription/cancel') && sent.method() === 'POST');
    await page.getByRole('button', { name: 'Hủy gói', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận hủy' }).click();
    await request;
    await page.getByRole('button', { name: 'Giữ gói' }).click();
    fail();
    await expect(page.getByText(CANCEL_FAILED)).toBeVisible();
  });

  test('offers no renewal while a cancelled plan still has days left', async ({ page }) => {
    await open(page, '/profile', STATES.cancelledPremium);
    await expect(page.getByText('Bạn đã hủy gói này. Premium vẫn dùng được đến 13 tháng 1, 2027.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gia hạn', exact: true })).toHaveCount(0);
  });

  test('offers renewal once a cancelled plan has run out', async ({ page }) => {
    await open(page, '/profile', {
      'GET /subscription': { body: { ...PREMIUM_SUBSCRIPTION, status: 'cancelled', endDate: '2026-12-20T02:00:00.000Z' } },
    });
    await page.getByRole('button', { name: 'Gia hạn', exact: true }).click();
    await expect(page).toHaveURL(/\/checkout\?/);
  });
});

test.describe('share dialog', () => {
  const LOAD_FAILED = 'Chưa tải được trạng thái chia sẻ.';
  const SHARED = { body: { enabled: true, shareToken: 'shareTokenForActionChecks0000001' } };

  async function openDialog(page: Page) {
    await page.getByRole('button', { name: 'Chia sẻ', exact: true }).first().click();
    return page.getByRole('dialog', { name: 'Chia sẻ bài nộp' });
  }

  test('keeps the switch and the link when loading them again fails', async ({ page }) => {
    const share: MockReply = { ...SHARED };
    await open(page, `/submissions/${TASK2_GRADING.submissionId}`, { 'GET /submissions/*/share': share });
    let dialog = await openDialog(page);
    await expect(dialog.getByRole('switch', { name: 'Đang bật chia sẻ' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    change(share, FAILURE);
    // Old enough to be loaded again when the dialog opens.
    await page.clock.setFixedTime(new Date(FIXED_NOW.getTime() + 60_000));
    const failed = page.waitForResponse((response) => response.url().endsWith('/share') && response.status() === 500);
    dialog = await openDialog(page);
    await (await failed).finished();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    await expect(dialog.getByRole('switch', { name: 'Đang bật chia sẻ' })).toBeChecked();
    await expect(dialog.getByRole('textbox', { name: 'Link chia sẻ' })).toHaveValue(/shareTokenForActionChecks0000001$/);
    await expect(dialog.getByText(LOAD_FAILED)).toHaveCount(0);
  });

  test('offers a retry instead of a guess when nothing could be loaded', async ({ page }) => {
    const share: MockReply = { ...FAILURE };
    await open(page, `/submissions/${TASK2_GRADING.submissionId}`, { 'GET /submissions/*/share': share });
    const dialog = await openDialog(page);
    await expect(dialog.getByText(LOAD_FAILED)).toBeVisible();
    await expect(dialog.getByRole('switch')).toHaveCount(0);

    change(share, SHARED);
    await dialog.getByRole('button', { name: 'Thử lại' }).click();
    await expect(dialog.getByRole('switch')).toBeChecked();
    await expect(dialog.getByText(LOAD_FAILED)).toHaveCount(0);
  });
});

test('Full Test: the rules and the warnings agree on which leave submits the test', async ({ page }) => {
  await installUiMocks(page);
  await page.goto('/questions?tab=full-test');
  const start = page.getByRole('button', { name: /Bắt đầu Full Test/i });
  await start.first().click();
  await expect(page.getByText('Sau 2 lần cảnh báo, lần rời tiếp theo hệ thống tự nộp bài.')).toBeVisible();
  await start.first().click();
  await page.getByRole('textbox', { name: /Task 1/i }).fill(SAMPLE_TASK1_ESSAY);

  const leave = () => page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const dialog = page.getByRole('alertdialog');
  for (const warning of [
    'Bạn đã rời bài thi. Nếu rời thêm 2 lần nữa, hệ thống sẽ tự động nộp bài.',
    'Cảnh báo lần cuối. Nếu rời bài thêm lần nữa, bài sẽ được nộp tự động.',
  ]) {
    await leave();
    await expect(dialog.getByText(warning)).toBeVisible();
    await expect(page).toHaveURL(/\/full-test$/);
    await dialog.getByRole('button', { name: 'Quay lại bài làm' }).click();
    await expect(dialog).toBeHidden();
  }
  await leave();
  await expect(page).toHaveURL(/\/full-test\/results$/);
});

test('page error: the cause goes to the console, not to the reader', async ({ page }) => {
  const logged: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') logged.push(message.text());
  });
  // A development build of React leaves the error uncaught instead; the console shows that too.
  page.on('pageerror', (error) => logged.push(String(error)));
  await open(page, '/submissions', STATES.brokenHistory);
  await expect(page.getByRole('heading', { level: 1, name: 'Đã xảy ra lỗi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tải lại' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/TypeError|Cannot read|undefined|null/);
  expect(logged.join('\n')).toMatch(/TypeError/);
});

test('signing in opens the page that asked for it', async ({ page }) => {
  let signedIn = false;
  await open(page, '/');
  await page.route('**/api/auth/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*, Authorization',
      'access-control-expose-headers': 'set-auth-token',
    };
    if (method === 'POST' && pathname === '/api/auth/sign-in/email') {
      signedIn = true;
      return route.fulfill({ headers: { ...headers, 'set-auth-token': 'new-token' }, json: { token: 'new-token', user: {} } });
    }
    if (pathname === '/api/auth/get-session' && !signedIn && method === 'GET') return route.fulfill({ headers, json: null });
    return route.fallback();
  });
  await page.goto('/sign-in?returnUrl=%2Fsubmissions');
  await page.getByRole('textbox', { name: 'Email' }).fill('hoc.vien@writebuddy.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('mat-khau-thu-1');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/submissions$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Lịch sử bài nộp' })).toBeVisible();
  await expect(page.locator('a[href^="/submissions/"]').first()).toBeVisible();
});

test.describe('weekly streak', () => {
  const sendEssay = async (page: Page) => {
    await page.locator('main textarea').first().fill(TASK2_ESSAY);
    await page.getByRole('button', { name: 'Chấm điểm' }).first().click();
    await expect(page).toHaveURL(/\/results$/);
  };

  test('asks for an essay, then celebrates the one that keeps the week, once', async ({ page }) => {
    const streak: MockReply = { ...STATES.streakLastDay['GET /tracking/streak'] };
    await open(page, '/questions', { 'GET /tracking/streak': streak });
    const card = page.getByRole('region', { name: 'Chuỗi tuần viết' });
    await expect(card).toContainText('Ngày cuối để giữ chuỗi 4 tuần');

    // Leads to the questions below, for the keyboard as well.
    await card.getByRole('button', { name: 'Viết bài tuần này' }).click();
    await expect(page.getByRole('tab', { name: 'Task 2' })).toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('tab', { selected: true })).toBeFocused();

    await page.getByRole('tab', { name: 'Task 2' }).click();
    await page.getByRole('button', { name: /Bắt đầu viết/ }).first().click();
    change(streak, STATES.streakKept['GET /tracking/streak']);
    await sendEssay(page);
    const celebration = page.getByRole('dialog', { name: /5 tuần liên tiếp/ });
    await expect(celebration).toBeVisible();
    await expect(celebration.getByRole('button', { name: 'Xem kết quả chấm' })).toBeFocused();
    await celebration.getByRole('button', { name: 'Xem kết quả chấm' }).click();
    await expect(celebration).toBeHidden();
    await expect(page.getByText('Chuỗi 5 tuần', { exact: true })).toBeVisible();

    await page.goto(`/submit/${MOCK_TASK2_QUESTION.id}`);
    await sendEssay(page);
    await expect(page.getByText('Chuỗi 5 tuần', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('leaves the questions and the result usable when it cannot be loaded', async ({ page }) => {
    await open(page, '/questions', STATES.streakUnavailable);
    await expect(page.getByText('Không tải được chuỗi tuần.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Bắt đầu viết/ }).first()).toBeVisible();
    await page.goto(`/submit/${MOCK_TASK2_QUESTION.id}`);
    await sendEssay(page);
    await expect(page.getByText('Nhận xét theo tiêu chí').first()).toBeVisible();
  });
});

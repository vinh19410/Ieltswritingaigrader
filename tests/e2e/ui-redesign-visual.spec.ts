import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
  FIXED_NOW,
  installUiMocks,
  SHARE_TOKEN,
  STATES,
  TASK1_GRADING,
  TASK1_SECTIONS,
  TASK2_ESSAY,
  TASK2_GRADING,
  TASK2_SECTIONS,
  type MockOverrides,
} from './helpers/ui-redesign-mock-routes';
import { MOCK_TASK1_QUESTION, MOCK_TASK2_QUESTION } from './helpers/full-test-mock-routes';

/**
 * Draws every screen in Light and Dark at three sizes, checks the rules that
 * hold for all of them, and puts each screen on one sheet for review.
 * Run part of it with `--grep`; point UI_SHEETS_DIR elsewhere to keep the sheets.
 */
const SHOTS_DIR = path.resolve('.playwright/ui-redesign');
const SHEETS_DIR = path.resolve(process.env.UI_SHEETS_DIR ?? path.join(SHOTS_DIR, 'sheets'));

const DEVICES = {
  desktop: { width: 1440, height: 900, touch: false },
  tablet: { width: 1024, height: 768, touch: true },
  phone: { width: 390, height: 844, touch: true },
  portrait: { width: 820, height: 1180, touch: true },
} as const;
type DeviceName = keyof typeof DEVICES;

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

const TASK1_ROOM = `/submit/${MOCK_TASK1_QUESTION.id}`;
const TASK2_ROOM = `/submit/${MOCK_TASK2_QUESTION.id}`;

interface Screen {
  name: string;
  path: string;
  state?: MockOverrides;
  /** Defaults to desktop, tablet and phone. */
  devices?: DeviceName[];
  /** Gets from the opened page to the state in the picture. */
  arrange?: (page: Page, device: DeviceName) => Promise<void>;
  /** The visible area only, for overlays and scrolled positions. */
  viewportOnly?: boolean;
  /** The screen stands outside the theme provider, so a new theme needs a reload. */
  reloadForTheme?: boolean;
}

const click = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first().click();

/** Waits until data and fonts are drawn. A reply that never comes keeps the network busy by design. */
async function settle(page: Page, hasPendingReply = false) {
  await page.waitForLoadState(hasPendingReply ? 'load' : 'networkidle');
  await page.evaluate(() => document.fonts.ready);
}

async function writeEssay(page: Page, sections: string[]) {
  const editors = page.locator('main textarea');
  await expect(editors).toHaveCount(sections.length);
  for (const [index, text] of sections.entries()) await editors.nth(index).fill(text);
}

/** The writing room refuses phones, so the essay is sent from a wide screen first. */
async function withWritingWidth(page: Page, device: DeviceName, act: () => Promise<void>) {
  if (device === 'phone') await page.setViewportSize({ width: DEVICES.tablet.width, height: DEVICES.tablet.height });
  await act();
  if (device === 'phone') await page.setViewportSize({ width: DEVICES.phone.width, height: DEVICES.phone.height });
}

async function gradeEssay(page: Page, device: DeviceName, room: string, sections: string[]) {
  await withWritingWidth(page, device, async () => {
    await page.goto(room);
    await writeEssay(page, sections);
    await click(page, 'Chấm điểm');
    await expect(page).toHaveURL(/\/results$/);
  });
  await expect(page.getByText('Nhận xét theo tiêu chí').first()).toBeVisible();
}

/** The app draws the two questions at random; `draw` settles which ones, 0 being the first and 0.99 the last. */
async function startFullTest(page: Page, draw = 0) {
  await page.goto('/questions?tab=full-test');
  const start = page.getByRole('button', { name: /Bắt đầu Full Test/i });
  await expect(start.first()).toBeVisible();
  await page.evaluate((value) => {
    Math.random = () => value;
  }, draw);
  await click(page, /Bắt đầu Full Test/i);
  await expect(page.getByText('Xác nhận đề thi')).toBeVisible();
  await click(page, /Bắt đầu Full Test/i);
  await expect(page).toHaveURL(/\/full-test$/);
  await page.getByRole('textbox', { name: /Task 1/i }).fill(TASK1_SECTIONS.join('\n\n'));
}

async function chooseOnboardingBand(page: Page) {
  await page.getByText('Tôi đã biết band').click();
  await click(page, 'Chọn band');
  await page.getByText('5.5', { exact: true }).click();
}

async function openAccountMenu(page: Page, device: DeviceName) {
  if (device === 'phone') await click(page, 'Đóng mở menu');
  await page.getByRole('button', { name: /Nguyễn Minh/ }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Theo máy' })).toBeVisible();
}

const jumpTo = (target: string) => async (page: Page) => {
  await page.getByRole('navigation', { name: 'Đi tới mục trong kết quả' }).getByRole('link', { name: target }).click();
  // Smooth scrolling is off, so the next frame already shows the section.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};

const TASK1_DETAIL = `/submissions/${TASK1_GRADING.submissionId}`;
const TASK2_DETAIL = `/submissions/${TASK2_GRADING.submissionId}`;
const WIDE: DeviceName[] = ['desktop', 'tablet'];
const WITH_PORTRAIT: DeviceName[] = ['desktop', 'tablet', 'phone', 'portrait'];

const SCREENS: Record<string, Screen[]> = {
  public: [
    { name: 'landing', path: '/', state: STATES.signedOut },
    { name: 'terms', path: '/terms', state: STATES.signedOut },
    { name: 'privacy', path: '/privacy', state: STATES.signedOut },
    { name: 'not-found', path: '/khong-co-trang-nay', state: STATES.signedOut },
    { name: 'page-error', path: '/submissions', state: STATES.brokenHistory, reloadForTheme: true },
    { name: 'shared-result', path: `/shared/${SHARE_TOKEN}` },
  ],
  auth: [
    { name: 'sign-in', path: '/sign-in', state: STATES.signedOut },
    { name: 'sign-up', path: '/sign-up', state: STATES.signedOut },
    { name: 'forgot-password', path: '/forgot-password', state: STATES.signedOut },
    { name: 'reset-password', path: '/reset-password?token=visual-check', state: STATES.signedOut },
    { name: 'reset-password-expired', path: '/reset-password', state: STATES.signedOut },
    { name: 'google-return-failed', path: '/sso-callback', state: STATES.signedOut },
    {
      name: 'google-return-pending',
      path: '/sign-in',
      state: { ...STATES.signedOut, ...STATES.googleExchangePending },
      arrange: async (page) => {
        await page.evaluate(() =>
          sessionStorage.setItem('wb_google_sign_in', JSON.stringify({ nonce: 'visual-check', returnUrl: '/questions' })),
        );
        await page.goto('/sso-callback#ott=visual-check&nonce=visual-check');
        await expect(page.getByRole('status')).toBeVisible();
      },
    },
  ],
  onboarding: [
    { name: 'onboarding-1-path', path: '/onboarding', state: STATES.newLearner },
    { name: 'onboarding-2-current-band', path: '/onboarding', state: STATES.newLearner, arrange: chooseOnboardingBand },
    {
      name: 'onboarding-3-entry-test',
      path: '/onboarding',
      state: STATES.newLearner,
      arrange: async (page) => {
        await click(page, 'Bắt đầu');
        await page.getByRole('textbox').fill(TASK2_SECTIONS[0]);
      },
    },
    {
      name: 'onboarding-3-entry-result',
      path: '/onboarding',
      state: STATES.newLearner,
      arrange: async (page) => {
        await click(page, 'Bắt đầu');
        await page.getByRole('textbox').fill(TASK2_SECTIONS[0]);
        await click(page, 'Nộp bài kiểm tra');
        await expect(page.getByRole('heading', { name: 'Band ước tính của bạn' })).toBeVisible();
      },
    },
    {
      name: 'onboarding-4-target-band',
      path: '/onboarding',
      state: STATES.newLearner,
      arrange: async (page) => {
        await chooseOnboardingBand(page);
        await click(page, 'Tiếp theo');
        await page.getByText('7.0', { exact: true }).click();
      },
    },
    {
      name: 'onboarding-5-done',
      path: '/onboarding',
      state: STATES.newLearner,
      arrange: async (page) => {
        await chooseOnboardingBand(page);
        await click(page, 'Tiếp theo');
        await page.getByText('7.0', { exact: true }).click();
        await click(page, 'Tiếp theo');
        await expect(page.getByRole('heading', { name: 'Bạn đã sẵn sàng!' })).toBeVisible();
      },
    },
  ],
  questions: [
    { name: 'questions-task2', path: '/questions', devices: WITH_PORTRAIT, arrange: (page) => page.getByRole('tab', { name: 'Task 2' }).click() },
    { name: 'streak-kept', path: '/questions', state: STATES.streakKept, devices: WITH_PORTRAIT },
    { name: 'streak-lost', path: '/questions', state: STATES.streakLost },
    { name: 'streak-never-started', path: '/questions', state: STATES.streakNeverStarted },
    { name: 'streak-last-day', path: '/questions', state: STATES.streakLastDay },
    { name: 'streak-unavailable', path: '/questions', state: STATES.streakUnavailable },
    { name: 'questions-task1', path: '/questions', arrange: (page) => page.getByRole('tab', { name: 'Task 1' }).click() },
    { name: 'questions-custom', path: '/questions?tab=custom' },
    { name: 'questions-full-test', path: '/questions?tab=full-test' },
    {
      name: 'questions-full-test-confirm',
      path: '/questions?tab=full-test',
      devices: WIDE,
      arrange: async (page) => {
        await click(page, /Bắt đầu Full Test/i);
        await expect(page.getByText('Xác nhận đề thi')).toBeVisible();
      },
    },
    {
      name: 'question-preview',
      path: '/questions',
      devices: ['phone', 'portrait'],
      viewportOnly: true,
      arrange: async (page) => {
        await page.getByRole('tab', { name: 'Task 1' }).click();
        await click(page, /Xem đề/);
        await expect(page.getByRole('dialog')).toBeVisible();
      },
    },
  ],
  writing: [
    { name: 'writing-task1', path: TASK1_ROOM, devices: WITH_PORTRAIT, viewportOnly: true },
    {
      name: 'writing-task2-draft',
      path: TASK2_ROOM,
      devices: WIDE,
      viewportOnly: true,
      arrange: (page) => writeEssay(page, TASK2_SECTIONS),
    },
    {
      name: 'writing-sample',
      path: TASK2_ROOM,
      devices: WIDE,
      viewportOnly: true,
      arrange: async (page) => {
        await page.getByRole('switch', { name: /Bài mẫu/ }).click();
        await expect(page.locator('main')).toContainText('information overload is common');
      },
    },
    { name: 'writing-quota-used-up', path: TASK2_ROOM, state: STATES.quotaUsedUp, devices: WIDE, viewportOnly: true },
    {
      name: 'writing-grading',
      path: TASK2_ROOM,
      state: STATES.gradingInProgress,
      devices: WIDE,
      viewportOnly: true,
      arrange: async (page) => {
        await writeEssay(page, TASK2_SECTIONS);
        await click(page, 'Chấm điểm');
        await expect(page.getByText('Bài viết đang được gửi đến giáo viên').first()).toBeVisible();
      },
    },
  ],
  results: [
    { name: 'results-task1', path: '/questions', arrange: (page, device) => gradeEssay(page, device, TASK1_ROOM, TASK1_SECTIONS) },
    { name: 'results-task2', path: '/questions', arrange: (page, device) => gradeEssay(page, device, TASK2_ROOM, TASK2_SECTIONS) },
    {
      name: 'streak-celebration',
      path: '/questions',
      state: STATES.streakKept,
      viewportOnly: true,
      arrange: async (page, device) => {
        await withWritingWidth(page, device, async () => {
          await page.goto(TASK2_ROOM);
          await writeEssay(page, TASK2_SECTIONS);
          await click(page, 'Chấm điểm');
          await expect(page.getByRole('dialog', { name: /5 tuần liên tiếp/ })).toBeVisible();
        });
      },
    },
    {
      name: 'streak-after-celebration',
      path: '/questions',
      state: STATES.streakKept,
      viewportOnly: true,
      arrange: async (page, device) => {
        await withWritingWidth(page, device, async () => {
          await page.goto(TASK2_ROOM);
          await writeEssay(page, TASK2_SECTIONS);
          await click(page, 'Chấm điểm');
          await click(page, 'Xem kết quả chấm');
          await expect(page.getByRole('dialog')).toHaveCount(0);
          await expect(page.getByText('Chuỗi 5 tuần', { exact: true })).toBeVisible();
        });
      },
    },
    { name: 'results-empty', path: '/results' },
    { name: 'submission-task1', path: TASK1_DETAIL },
    { name: 'submission-task2-errors', path: TASK2_DETAIL, viewportOnly: true, arrange: jumpTo('Lỗi') },
    { name: 'submission-task2-logic', path: TASK2_DETAIL, viewportOnly: true, arrange: jumpTo('Logic') },
    { name: 'submission-task2-rewrite', path: TASK2_DETAIL, viewportOnly: true, arrange: jumpTo('Bài viết lại') },
  ],
  'full-test': [
    { name: 'full-test-session', path: '/questions', devices: WITH_PORTRAIT, viewportOnly: true, arrange: async (page, device) => {
      const blocked = device === 'phone' || device === 'portrait';
      if (blocked) await page.setViewportSize({ width: DEVICES.tablet.width, height: DEVICES.tablet.height });
      await startFullTest(page);
      if (blocked) await page.setViewportSize({ width: DEVICES[device].width, height: DEVICES[device].height });
    } },
    {
      name: 'full-test-proctor',
      path: '/questions',
      devices: WIDE,
      viewportOnly: true,
      arrange: async (page) => {
        await startFullTest(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.getByRole('alertdialog')).toBeVisible();
      },
    },
    {
      name: 'full-test-results',
      path: '/questions',
      arrange: async (page, device) => {
        await withWritingWidth(page, device, async () => {
          await startFullTest(page);
          await page.getByRole('group', { name: 'Task 1 / Task 2' }).getByRole('button', { name: 'Task 2' }).click();
          await page.getByRole('textbox', { name: /Task 2/i }).fill(TASK2_ESSAY);
          await click(page, 'Nộp bài Full Test');
          await expect(page).toHaveURL(/\/full-test\/results$/);
        });
        await expect(page.getByRole('heading', { name: 'Kết quả Full Test' })).toBeVisible();
      },
    },
  ],
  account: [
    { name: 'tracking', path: '/tracking' },
    { name: 'tracking-empty', path: '/tracking', state: STATES.noSubmissions },
    { name: 'history', path: '/submissions' },
    { name: 'history-empty', path: '/submissions', state: STATES.noSubmissions },
    // Hidden by default: set the flag for both the web server and this command to draw it.
    ...(process.env.VITE_LEADERBOARD_ENABLED === 'true' ? [{ name: 'leaderboard', path: '/leaderboard' }] : []),
    { name: 'profile', path: '/profile', state: STATES.premium },
    { name: 'account-menu', path: '/questions', viewportOnly: true, arrange: openAccountMenu },
  ],
  billing: [
    { name: 'plans', path: '/plans' },
    { name: 'plans-active', path: '/plans', state: STATES.premium },
    { name: 'plans-cancelled', path: '/plans', state: STATES.cancelledPremium },
    { name: 'checkout-creating', path: '/checkout?tier=premium&period=monthly', state: STATES.orderCreating },
    { name: 'checkout-qr', path: '/checkout?tier=premium&period=monthly' },
    { name: 'checkout-paid', path: '/checkout?tier=premium&period=monthly', state: STATES.orderPaid },
    { name: 'checkout-expired', path: '/checkout?tier=premium&period=monthly', state: STATES.orderExpired },
    { name: 'checkout-failed', path: '/checkout?tier=premium&period=monthly', state: STATES.orderFailed },
  ],
  admin: [
    { name: 'admin-overview', path: '/admin' },
    { name: 'admin-questions', path: '/admin/questions' },
    { name: 'admin-question-edit', path: `/admin/questions/${MOCK_TASK1_QUESTION.id}` },
    { name: 'admin-users', path: '/admin/users' },
    { name: 'admin-feedback', path: '/admin/feedback' },
  ],
};

async function newPage(browser: Browser, device: DeviceName, state?: MockOverrides): Promise<{ context: BrowserContext; page: Page; errors: string[] }> {
  const { width, height, touch } = DEVICES[device];
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(FIXED_NOW);
  await installUiMocks(page, state);
  return { context, page, errors };
}

/** Same signal another tab sends, so the page keeps its state while the theme changes. */
async function switchTheme(page: Page, theme: Theme, reload = false) {
  await page.evaluate((next) => {
    localStorage.setItem('theme', next);
    window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: next }));
  }, theme);
  if (reload) {
    await page.reload();
    await settle(page);
  }
  await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
}

async function checkEveryScreenRules(page: Page, label: string, isPassing: boolean) {
  const found = await page.evaluate(async () => {
    const limit = document.documentElement.clientWidth;
    const isClipped = (element: Element) => {
      for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflowX !== 'visible') return true;
      }
      return false;
    };
    return {
      // The app shell keeps its own title in the page and hides it when the content brings one.
      headings: [...document.querySelectorAll('h1')].filter((heading) => heading.checkVisibility()).map((heading) => heading.textContent?.trim()),
      overflow: document.documentElement.scrollWidth - limit,
      widest: [...document.body.querySelectorAll('*')]
        .filter((element) => element.getBoundingClientRect().right > limit + 1 && !isClipped(element))
        .slice(0, 3)
        .map((element) => `${element.tagName.toLowerCase()}.${element.getAttribute('class')?.slice(0, 80)}`),
      // Loaded on demand: a page in English has not fetched these glyphs yet.
      hasVietnameseFont: (await document.fonts.load('16px Inter', 'ặẫếộữ')).length > 0,
    };
  });
  // A spinner that gives way to the next page has a status message instead of a title.
  if (!isPassing) expect.soft(found.headings, `${label}: one h1`).toHaveLength(1);
  expect.soft(found.overflow, `${label}: scrolls sideways because of ${found.widest.join(' | ')}`).toBeLessThanOrEqual(0);
  expect.soft(found.hasVietnameseFont, `${label}: Vietnamese glyphs`).toBe(true);
}

/** One picture per screen: themes in rows, devices in columns. */
async function buildSheet(browser: Browser, screen: Screen, devices: DeviceName[]) {
  const columnWidth = { desktop: 720, tablet: 560, phone: 300, portrait: 420 } satisfies Record<DeviceName, number>;
  const rows = await Promise.all(
    THEMES.map(async (theme) => {
      const cells = await Promise.all(
        devices.map(async (device) => {
          const image = await readFile(path.join(SHOTS_DIR, screen.name, `${device}-${theme}.jpg`), 'base64');
          return `<figure style="width:${columnWidth[device]}px"><figcaption>${device} · ${theme}</figcaption><div><img src="data:image/jpeg;base64,${image}"></div></figure>`;
        }),
      );
      return `<section>${cells.join('')}</section>`;
    }),
  );
  const page = await browser.newPage({ viewport: { width: devices.reduce((sum, device) => sum + columnWidth[device] + 16, 16), height: 600 } });
  await page.setContent(
    `<style>body{margin:0;padding:8px;background:#8b93a3;font:600 13px sans-serif}section{display:flex;align-items:flex-start}figure{margin:8px}div{max-height:1500px;overflow:hidden}img{display:block;width:100%}figcaption{padding:4px 0}</style>${rows.join('')}`,
  );
  await page.waitForFunction(() => [...document.images].every((image) => image.complete));
  await page.screenshot({ path: path.join(SHEETS_DIR, `${screen.name}.jpg`), fullPage: true, type: 'jpeg', quality: 78 });
  await page.close();
}

test.describe.configure({ timeout: 120_000 });
// Three devices load at once, but a missing button should still fail long before the test does.
test.use({ actionTimeout: 15_000 });

test.beforeAll(async () => {
  await mkdir(SHEETS_DIR, { recursive: true });
});

for (const [group, screens] of Object.entries(SCREENS)) {
  test.describe(`screens: ${group}`, () => {
    for (const screen of screens) {
      test(screen.name, async ({ browser }) => {
        const devices = screen.devices ?? ['desktop', 'tablet', 'phone'];
        const hasPendingReply = Object.values<MockOverrides[string]>(screen.state ?? {}).some((reply) => reply.hang);
        const draw = async (device: DeviceName) => {
          const { context, page, errors } = await newPage(browser, device, screen.state);
          await page.goto(screen.path);
          await settle(page, hasPendingReply);
          await screen.arrange?.(page, device);
          await settle(page, hasPendingReply);

          for (const theme of THEMES) {
            await switchTheme(page, theme, screen.reloadForTheme);
            await page.screenshot({
              path: path.join(SHOTS_DIR, screen.name, `${device}-${theme}.jpg`),
              fullPage: !screen.viewportOnly,
              animations: 'disabled',
              type: 'jpeg',
              quality: 85,
            });
          }
          await checkEveryScreenRules(page, `${screen.name} at ${device}`, hasPendingReply);
          if (screen.name !== 'page-error') expect.soft(errors, `${screen.name} at ${device}: script errors`).toEqual([]);
          await context.close();
        };
        await Promise.all(devices.map(draw));
        await buildSheet(browser, screen, devices);
      });
    }
  });
}

test.describe('theme choice', () => {
  test('is kept after a reload, shared with the landing page and drawn before the app starts', async ({ browser }) => {
    const { context, page } = await newPage(browser, 'desktop');
    await page.goto('/questions');
    await openAccountMenu(page, 'desktop');
    await expect(page.getByRole('menuitemradio', { name: 'Sáng' })).toBeChecked();
    await page.getByRole('menuitemradio', { name: 'Tối' }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    // Without the app's scripts, only the page itself can have set the class.
    await page.route('**/assets/*.js', (route) => route.abort());
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.unroute('**/assets/*.js');

    await page.reload();
    await openAccountMenu(page, 'desktop');
    await expect(page.getByRole('menuitemradio', { name: 'Tối' })).toBeChecked();

    const landing = await context.newPage();
    await installUiMocks(landing, STATES.signedOut);
    await landing.goto('/');
    await expect(landing.getByRole('button', { name: 'Chuyển sang giao diện sáng' }).first()).toBeVisible();
    await expect(landing.locator('html')).toHaveClass(/\bdark\b/);
    await context.close();
  });

  test('follows the device when asked to', async ({ browser }) => {
    const { context, page } = await newPage(browser, 'desktop');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/questions');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    await openAccountMenu(page, 'desktop');
    await page.getByRole('menuitemradio', { name: 'Theo máy' }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    await context.close();
  });
});

test.describe('writing room', () => {
  test('offers to submit or keep writing when the time is up', async ({ browser }) => {
    const { context, page } = await newPage(browser, 'tablet');
    await page.clock.install({ time: FIXED_NOW });
    await page.goto(TASK2_ROOM);
    await writeEssay(page, TASK2_SECTIONS);
    await page.clock.runFor(40 * 60 * 1000 + 2000);
    const dialog = page.getByRole('alertdialog', { name: 'Đã hết giờ' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Tiếp tục viết' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('main textarea').first()).toHaveValue(TASK2_SECTIONS[0]);
    await context.close();
  });

  test('says so when the picture of a Full Test question cannot load', async ({ browser }) => {
    const { context, page } = await newPage(browser, 'tablet');
    await startFullTest(page, 0.99);
    await expect(page.getByText('Không tải được hình của đề')).toBeVisible();
    await context.close();
  });

  test('shows the question picture enlarged for editors too', async ({ browser }) => {
    const { context, page } = await newPage(browser, 'desktop');
    await page.goto(`/admin/questions/${MOCK_TASK1_QUESTION.id}`);
    await settle(page);
    await click(page, 'Phóng to ảnh câu hỏi');
    await expect(page.getByRole('dialog').getByRole('img').first()).toBeVisible();
    await page.screenshot({ path: path.join(SHEETS_DIR, 'admin-zoom.jpg'), type: 'jpeg', quality: 80 });
    await context.close();
  });
});

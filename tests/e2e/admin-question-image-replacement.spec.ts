import { expect, test, type Page } from '@playwright/test';
import { MOCK_TASK1_QUESTION } from './helpers/full-test-mock-routes';
import { FIXED_NOW, installUiMocks, type MockReply } from './helpers/ui-redesign-mock-routes';

/** Replacing a question image, and where "tạo lại 3 nội dung" continues after a failed step. */
test.use({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', actionTimeout: 8_000 });

const OLD_IMAGE_URL = 'http://localhost:9201/question-chart.svg?original';
const NEW_IMAGE_URL = 'http://localhost:9201/question-chart.svg?replacement';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Opens the edit page with a pipeline whose collocations step fails, and records what the page sends. */
async function openEditPage(
  page: Page,
  {
    saveReply = { body: {} },
    watermarkReply = { status: 502, body: { message: 'Watermark service failed' } },
    questionFields = {},
  }: { saveReply?: MockReply; watermarkReply?: MockReply; questionFields?: Record<string, unknown> } = {},
) {
  const question = {
    ...MOCK_TASK1_QUESTION,
    imageUrl: OLD_IMAGE_URL,
    tags: ['housing'],
    status: 'published',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...questionFields,
  };
  const failure: MockReply = { status: 503, body: { message: 'Collocation generation failed' } };
  await page.clock.setFixedTime(FIXED_NOW);
  await installUiMocks(page, {
    'POST /admin/questions/upload-image': { body: { imageUrl: NEW_IMAGE_URL } },
    'GET /admin/questions/*': { body: question },
    'PATCH /admin/questions/*': saveReply,
    'POST /admin/questions/*/remove-watermark': watermarkReply,
    'POST /admin/questions/*/generate-writing-guide': { body: {} },
    'POST /admin/questions/*/generate-collocations': failure,
    'POST /admin/questions/*/generate-sample-essay': { body: {} },
  });

  const steps: string[] = [];
  const saves: Record<string, unknown>[] = [];
  const uploads: string[] = [];
  page.on('request', (request) => {
    const step = request.url().match(/\/generate-([a-z-]+)/)?.[1];
    if (step && request.method() === 'POST') steps.push(step);
    if (request.method() === 'PATCH') saves.push(request.postDataJSON());
    if (request.url().endsWith('/upload-image') && request.method() === 'POST') {
      uploads.push(request.postDataBuffer()?.toString('latin1') ?? '');
    }
  });
  await page.goto('/admin/questions/q-task1-housing-1918-2011');
  return { question, steps, saves, uploads };
}

async function regenerateUntilCollocationsFail(page: Page) {
  const failed = page.waitForResponse(
    (response) => response.url().includes('/generate-collocations') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Tạo lại theo framework hiện tại' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Tạo lại 3 nội dung' }).click();
  await failed;
  await expect(page.getByText('Collocation generation failed (dừng ở collocations)').first()).toBeVisible();
  // The button is ready again once the run has ended.
  await expect(page.getByRole('button', { name: 'Tạo lại theo framework hiện tại' })).toBeEnabled();
}

async function uploadNewImage(page: Page) {
  await page.locator('input[type="file"]').setInputFiles({ name: 'chart.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByAltText('Xem trước ảnh câu hỏi')).toHaveAttribute('src', NEW_IMAGE_URL);
}

async function save(page: Page) {
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByText('Đã lưu thay đổi.')).toBeVisible();
}

test('a replaced image makes the next run start from the writing guide', async ({ page }) => {
  const { steps, saves, uploads } = await openEditPage(page);
  await regenerateUntilCollocationsFail(page);
  expect(steps).toEqual(['writing-guide', 'collocations']);

  await uploadNewImage(page);
  await save(page);
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).not.toContain('existingImageUrl');
  expect(saves).toEqual([expect.objectContaining({ imageUrl: NEW_IMAGE_URL, sourceImageUrl: null })]);

  steps.length = 0;
  await regenerateUntilCollocationsFail(page);
  expect(steps).toEqual(['writing-guide', 'collocations']);
});

test('a title edit keeps the image and continues from the failed step', async ({ page }) => {
  const { steps, saves } = await openEditPage(page);
  await regenerateUntilCollocationsFail(page);

  await page.getByRole('textbox', { name: 'Title' }).fill('A clearer title');
  await save(page);
  expect(saves).toEqual([expect.objectContaining({ title: 'A clearer title' })]);
  expect(saves[0]).not.toHaveProperty('imageUrl');

  steps.length = 0;
  await regenerateUntilCollocationsFail(page);
  expect(steps).toEqual(['collocations']);
});

// The server may have stored the change even though the request failed.
test('a failed save of a new image also starts over', async ({ page }) => {
  const { steps } = await openEditPage(page, {
    saveReply: { status: 503, body: { message: 'unavailable' } },
  });
  await regenerateUntilCollocationsFail(page);
  await uploadNewImage(page);
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByText(/503/)).toBeVisible();

  steps.length = 0;
  await regenerateUntilCollocationsFail(page);
  expect(steps).toEqual(['writing-guide', 'collocations']);
});

test('a failed watermark removal also starts over', async ({ page }) => {
  const { steps } = await openEditPage(page);
  await regenerateUntilCollocationsFail(page);
  await page.getByRole('button', { name: /Xóa watermark/ }).click();
  await expect(page.getByText(/Watermark service failed/)).toBeVisible();

  steps.length = 0;
  await regenerateUntilCollocationsFail(page);
  expect(steps).toEqual(['writing-guide', 'collocations']);
});

test('removing a watermark from a published question asks before AI content expires', async ({ page }) => {
  const { question } = await openEditPage(page, {
    questionFields: { hasWritingGuide: true, hasCollocations: true, hasSampleEssay: true },
    watermarkReply: { body: { ...MOCK_TASK1_QUESTION, imageUrl: NEW_IMAGE_URL } },
  });
  const removals: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/remove-watermark')) removals.push(request.url());
  });
  const preview = page.getByAltText('Xem trước ảnh câu hỏi');
  const removeButton = page.getByRole('button', { name: /Xóa watermark/ });
  const answerNextDialog = async (accept: boolean) => {
    const dialogPromise = page.waitForEvent('dialog');
    const click = removeButton.click();
    const dialog = await dialogPromise;
    expect(dialog.message()).toContain('tốn chi phí AI');
    await (accept ? dialog.accept() : dialog.dismiss());
    await click;
  };

  await answerNextDialog(false);
  await expect(removeButton).toBeEnabled();
  await expect(preview).toHaveAttribute('src', OLD_IMAGE_URL);
  expect(removals).toHaveLength(0);

  question.imageUrl = NEW_IMAGE_URL;
  await answerNextDialog(true);
  await expect(page.getByText(/Đã xóa watermark/)).toBeVisible();
  await expect(preview).toHaveAttribute('src', NEW_IMAGE_URL);
  expect(removals).toHaveLength(1);
});

test('a form opened before someone else replaced the image keeps and shows the new one', async ({ page }) => {
  const { question, saves } = await openEditPage(page);
  const preview = page.getByAltText('Xem trước ảnh câu hỏi');
  await expect(preview).toHaveAttribute('src', OLD_IMAGE_URL);

  question.imageUrl = NEW_IMAGE_URL;
  await page.getByRole('textbox', { name: 'Title' }).fill('A clearer title');
  await save(page);
  expect(saves[0]).not.toHaveProperty('imageUrl');
  await expect(preview).toHaveAttribute('src', NEW_IMAGE_URL);
  // Nothing is left to save, so leaving the page must not ask for confirmation.
  let asked = false;
  page.on('dialog', (dialog) => {
    asked = true;
    void dialog.accept();
  });
  await page.getByRole('link', { name: 'Back to Questions' }).click();
  await expect(page).toHaveURL(/\/admin\/questions$/);
  expect(asked).toBe(false);
});

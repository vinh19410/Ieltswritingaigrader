import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  installFullTestMocks,
  MOCK_TASK1_QUESTION,
  MOCK_TASK2_QUESTION,
  SAMPLE_TASK1_ESSAY,
  SAMPLE_TASK2_ESSAY,
} from './helpers/full-test-mock-routes';

const EVIDENCE_DIR = path.resolve(process.cwd(), 'test-results/full-test-evidence');

async function captureStepEvidence(page: Page, testInfo: TestInfo, filename: string, label: string) {
  await mkdir(EVIDENCE_DIR, { recursive: true });
  const filePath = path.join(EVIDENCE_DIR, filename);
  const buffer = await page.screenshot({ path: filePath, fullPage: false });
  await testInfo.attach(label, { body: buffer, contentType: 'image/png' });
}

test.describe('Full Test IELTS Writing E2E', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('hoàn thành trọn vẹn luồng Full Test (Setup -> Confirm -> Task 1 & 2 -> Proctor Warning -> Submit -> Results)', async ({
    page,
  }, testInfo) => {
    await installFullTestMocks(page, { submitDelayMs: 1200 });

    // Bước 1: Mở màn hình khởi tạo Full Test (/questions?tab=full-test)
    await page.goto('/questions?tab=full-test', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Thi thử IELTS Writing đủ 2 phần' })).toBeVisible();
    await expect(page.getByText('Full Test ngẫu nhiên')).toBeVisible();
    await expect(page.getByText('Hệ thống chọn ngẫu nhiên một đề cho mỗi task.')).toBeVisible();
    await captureStepEvidence(page, testInfo, '01-full-test-setup-mode.png', 'Bước 1: Màn hình khởi tạo Full Test');

    // Bước 2: Nhấn chọn đề ngẫu nhiên -> Xác nhận cặp đề Task 1 + Task 2
    await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
    await expect(page.getByText('Xác nhận đề thi')).toBeVisible();
    await expect(page.getByText(MOCK_TASK1_QUESTION.prompt)).toBeVisible();
    await expect(page.getByText(MOCK_TASK2_QUESTION.prompt)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Random lại' })).toBeVisible();
    await captureStepEvidence(page, testInfo, '02-full-test-confirm-questions.png', 'Bước 2: Xác nhận cặp đề Task 1 & Task 2');

    // Bước 3: Bắt đầu phiên thi 60 phút (/full-test) - Giao diện Task 1 ban đầu
    await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
    await expect(page).toHaveURL(/\/full-test$/);
    await expect(page.getByRole('heading', { name: 'Task 1' })).toBeVisible();
    await expect(page.getByText(MOCK_TASK1_QUESTION.prompt)).toBeVisible();
    const task1Textarea = page.getByRole('textbox', { name: /Task 1/i });
    await expect(task1Textarea).toBeVisible();
    await expect(page.getByText('0 từ')).toBeVisible();
    await captureStepEvidence(page, testInfo, '03-full-test-session-task1-initial.png', 'Bước 3: Phiên làm bài Full Test - Task 1 ban đầu');

    // Bước 4: Soạn thảo bài viết Task 1 và kiểm tra bộ đếm từ
    await task1Textarea.fill(SAMPLE_TASK1_ESSAY);
    const expectedTask1Words = SAMPLE_TASK1_ESSAY.trim().split(/\s+/).length;
    await expect(page.getByText(`${expectedTask1Words} từ`)).toBeVisible();
    await captureStepEvidence(page, testInfo, '04-full-test-session-task1-essay-typed.png', 'Bước 4: Đã nhập bài làm Task 1 kèm đếm từ');

    // Bước 5: Chuyển sang Task 2, nhập bài luận và xác minh giữ nguyên nội dung khi chuyển đổi
    const taskSwitchGroup = page.getByRole('group', { name: 'Task 1 / Task 2' });
    await taskSwitchGroup.getByRole('button', { name: 'Task 2' }).click();
    await expect(page.getByRole('heading', { name: 'Task 2' })).toBeVisible();
    await expect(page.getByText(MOCK_TASK2_QUESTION.prompt)).toBeVisible();
    const task2Textarea = page.getByRole('textbox', { name: /Task 2/i });
    await task2Textarea.fill(SAMPLE_TASK2_ESSAY);
    const expectedTask2Words = SAMPLE_TASK2_ESSAY.trim().split(/\s+/).length;
    await expect(page.getByText(`${expectedTask2Words} từ`)).toBeVisible();
    await captureStepEvidence(page, testInfo, '05-full-test-session-task2-essay-typed.png', 'Bước 5: Chuyển sang Task 2 và nhập bài luận');

    // Xác minh chuyển lại Task 1 vẫn còn nguyên bài viết rồi quay lại Task 2
    await taskSwitchGroup.getByRole('button', { name: 'Task 1' }).click();
    await expect(page.getByRole('textbox', { name: /Task 1/i })).toHaveValue(SAMPLE_TASK1_ESSAY);
    await taskSwitchGroup.getByRole('button', { name: 'Task 2' }).click();

    // Bước 6: Kiểm thử cảnh báo giám sát phòng thi (Proctor Warning khi rời cửa sổ làm bài)
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
    });
    const proctorDialog = page.getByRole('alertdialog');
    await expect(proctorDialog).toBeVisible();
    await expect(proctorDialog.getByText('XIN HÃY QUAY LẠI BÀI LÀM')).toBeVisible();
    await captureStepEvidence(page, testInfo, '06-full-test-proctor-warning-dialog.png', 'Bước 6: Cảnh báo Proctor khi rời màn hình thi');
    await proctorDialog.getByRole('button', { name: 'Quay lại bài làm' }).click();
    await expect(proctorDialog).toBeHidden();

    // Bước 7: Nộp bài Full Test -> Chụp trạng thái đang chấm bài (GradingInProgressOverlay)
    await page.getByRole('button', { name: 'Nộp bài Full Test' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await captureStepEvidence(page, testInfo, '07-full-test-submitting-overlay.png', 'Bước 7: Trạng thái đang chấm bài Full Test');

    // Bước 8: Màn hình Kết quả Full Test (/full-test/results) - Tổng kết Band & Chi tiết Task 1
    await expect(page).toHaveURL(/\/full-test\/results$/);
    await expect(page.getByRole('heading', { name: 'Kết quả Full Test' })).toBeVisible();
    await expect(page.getByText('Trung bình')).toBeVisible();
    await expect(page.getByText('7.0').first()).toBeVisible();
    const activeTabPanel = page.getByRole('tabpanel');
    await expect(activeTabPanel.getByText('Overview tóm tắt chính xác xu hướng đảo chiều giữa thuê nhà và sở hữu nhà.')).toBeVisible();
    await captureStepEvidence(page, testInfo, '08-full-test-results-summary-and-task1.png', 'Bước 8: Kết quả Full Test - Tổng kết Band & Chi tiết Task 1');

    // Bước 9: Chuyển sang Tab Kết quả Task 2 trên trang kết quả
    await page.getByRole('tab', { name: 'Task 2' }).click();
    await expect(activeTabPanel.getByText('Trả lời trọn vẹn cả hai vế thảo luận và thể hiện quan điểm cá nhân rõ ràng.')).toBeVisible();
    await captureStepEvidence(page, testInfo, '09-full-test-results-task2-tab.png', 'Bước 9: Kết quả Full Test - Tổng quan Task 2');

    // Bước 10: Cuộn xuống phần Bài viết có chú thích & Nhận xét chi tiết theo tiêu chí
    const annotatedHeading = activeTabPanel.getByText('Bài viết có chú thích').first();
    await annotatedHeading.scrollIntoViewIfNeeded();
    await expect(annotatedHeading).toBeVisible();
    await captureStepEvidence(page, testInfo, '10-full-test-results-annotated-feedback.png', 'Bước 10: Bài viết có chú thích inline & phân tích tiêu chí');
  });

  test('xử lý đúng trường hợp nộp bài khi để trống 1 task (No response)', async ({ page }, testInfo) => {
    await installFullTestMocks(page);

    await page.goto('/questions?tab=full-test', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
    await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
    await expect(page).toHaveURL(/\/full-test$/);

    // Để trống Task 1, chỉ nhập Task 2 (band 7.5 -> Overall (0 + 2*7.5)/3 = 5.0)
    const taskSwitchGroup = page.getByRole('group', { name: 'Task 1 / Task 2' });
    await taskSwitchGroup.getByRole('button', { name: 'Task 2' }).click();
    await page.getByRole('textbox', { name: /Task 2/i }).fill(SAMPLE_TASK2_ESSAY);
    await page.getByRole('button', { name: 'Nộp bài Full Test' }).click();

    await expect(page).toHaveURL(/\/full-test\/results$/);
    await expect(page.getByRole('heading', { name: 'Kết quả Full Test' })).toBeVisible();
    await expect(page.getByText('Không có bài làm').first()).toBeVisible();
    await expect(page.getByText('5.0').first()).toBeVisible();
    await expect(page.getByRole('tabpanel').getByText('Task này để trống nên được ghi nhận là No response và không được gửi đến giáo viên để chấm.')).toBeVisible();
    await captureStepEvidence(page, testInfo, '11-full-test-no-response-case.png', 'Bước 11: Kết quả Full Test khi bỏ trống Task 1 (No response)');
  });
});

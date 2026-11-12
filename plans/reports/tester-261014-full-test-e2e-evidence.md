# E2E Test Report: Full Test Feature (`2026-10-14`)

## Summary
- **Runner:** Playwright (`pnpm run test:e2e`, Chromium `1440x900`)
- **Spec:** `tests/e2e/full-test.spec.ts` + `tests/e2e/helpers/full-test-mock-routes.ts`
- **Result:** `2 passed (10.3s)`, `pnpm run typecheck` pass.
- **Evidence Dir:** `test-results/full-test-evidence/` (cũng được đính kèm vào `playwright-report/index.html` qua `testInfo.attach`).

## Step-by-Step Screenshot Evidence

| Bước | File Screenshot | Nội dung xác minh | Kết quả |
|---|---|---|---|
| 1 | `test-results/full-test-evidence/01-full-test-setup-mode.png` | Màn hình `/questions?tab=full-test`: hiển thị badge `60 phút · Task 1 + Task 2`, tiêu đề `Thi thử IELTS Writing đủ 2 phần`, thẻ `Bắt đầu Full Test` (`Full Test ngẫu nhiên`). | PASS |
| 2 | `test-results/full-test-evidence/02-full-test-confirm-questions.png` | Màn hình `Xác nhận đề thi`: hiển thị song song đề ngẫu nhiên `Task 1` & `Task 2`, cùng các nút `Quay lại`, `Random lại`, `Bắt đầu Full Test`. | PASS |
| 3 | `test-results/full-test-evidence/03-full-test-session-task1-initial.png` | Vào phiên thi `/full-test`: đồng hồ đếm ngược `60:00`, khung trái hiển thị đề + biểu đồ `Task 1`, khung phải là ô nhập bài (`0 từ`), thanh dưới có nút chuyển `Task 1` / `Task 2` và `Nộp bài Full Test`. | PASS |
| 4 | `test-results/full-test-evidence/04-full-test-session-task1-essay-typed.png` | Nhập bài viết `Task 1`: cập nhật chính xác bộ đếm từ (`71 từ`). | PASS |
| 5 | `test-results/full-test-evidence/05-full-test-session-task2-essay-typed.png` | Chuyển sang `Task 2`: hiển thị đề `Task 2`, nhập bài luận (`67 từ`), giữ nguyên nội dung khi chuyển qua lại giữa `Task 1` và `Task 2`. | PASS |
| 6 | `test-results/full-test-evidence/06-full-test-proctor-warning-dialog.png` | Rời cửa sổ thi (`blur`): hiển thị hộp thoại cảnh báo Proctor `XIN HÃY QUAY LẠI BÀI LÀM` (`Còn 2 lần cảnh báo...`) và đóng khi bấm `Quay lại bài làm`. | PASS |
| 7 | `test-results/full-test-evidence/07-full-test-submitting-overlay.png` | Bấm `Nộp bài Full Test`: hiển thị `GradingInProgressOverlay` (`Đang đọc bài viết...`) trong lúc chờ `POST /grading/full-test`. | PASS |
| 8 | `test-results/full-test-evidence/08-full-test-results-summary-and-task1.png` | Điều hướng sang `/full-test/results`: hiển thị `FullTestResultsSummary` (`Task 1: 6.5`, `Task 2: 7.5`, `Trung bình: 7.0` theo trọng số `(6.5 + 2×7.5)/3 = 7.0`) và chi tiết điểm 4 tiêu chí `Task 1`. | PASS |
| 9 | `test-results/full-test-evidence/09-full-test-results-task2-tab.png` | Chuyển sang tab `Task 2` trên `/full-test/results`: hiển thị band `7.5 / 9 (Tốt)` và điểm 4 tiêu chí của `Task 2`. | PASS |
| 10 | `test-results/full-test-evidence/10-full-test-results-annotated-feedback.png` | Cuộn xuống chi tiết kết quả: hiển thị `Điểm mạnh & định hướng nâng cao`, `Bài viết có chú thích` kèm highlight lỗi inline (`1 trường hợp`), và tab phân tích tiêu chí. | PASS |
| 11 | `test-results/full-test-evidence/11-full-test-no-response-case.png` | Kịch bản để trống `Task 1` (`status: "no_response"`): tổng kết hiển thị `Task 1: Không có bài làm`, `Task 2: 7.5`, `Trung bình: 5.0` (`(0 + 2×7.5)/3 = 5.0`) cùng `FullTestNoResponsePanel`. | PASS |

## Unresolved Questions
- Không có.

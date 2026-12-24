---
phase: 8
title: "Phiên và kết quả Full Test"
status: pending
depends_on: [5, 7]
---

# Pha 08 — Full Test

## Mục tiêu

Giao diện phiên thi 60 phút và trang kết quả chung. **Không đổi một dòng logic giám sát hay tự nộp.**

Đặc tả: [mục 4](design-spec.md#4-các-màn-prototype-không-có), hai dòng Full Test; kiểu ô soạn theo mục 3.3.

## File Ownership

**Sửa**
- `src/app/components/{full-test-session,full-test-countdown-timer,full-test-proctor-warning-dialog,full-test-results,full-test-results-summary,full-test-no-response-panel}.tsx`
- `src/i18n/locales/{vi,en}/exam.json`

**Không sửa:** `use-exam-proctor.ts`, `exam-proctor-dom.ts`, `full-test-proctor-violation-reducer.ts`, `use-full-test-submission.ts`, `app-flow-store.ts`, `routes/_fullscreen/full-test*.tsx`, `tests/e2e/helpers/full-test-mock-routes.ts` (auth pha 5).

## Các bước

1. Phiên thi tối giản: đồng hồ, chuyển Task, đề, ô soạn serif, đếm từ, nộp. Không Mèo, không FAB, không nút Quay lại.
2. Hộp cảnh báo giám sát: chỉ đổi lớp và chữ hiển thị; giữ nút, sự kiện và điều kiện mở.
3. Kết quả: 3 ô Task 1, Task 2, band chung; giữ tab dưới 1536 và 2 cột từ 1536; giữ thử lại Task 2 và trạng thái không có bài.

## Lưu ý từ pha trước

- Pha 05 đã đổi giao diện lớp phủ chờ chấm và cảnh báo độ dài, hai thành phần Full Test dùng chung. Kiểm tra cả hai trong phiên thi: lớp phủ khi đang nộp, cảnh báo khi bài ngắn, ở Task 1 và Task 2.

## Tiêu chí nghiệm thu

- `tests/e2e/full-test.spec.ts` chạy xanh ở pha 12 mà **không** sửa file helper.
- Gõ Task 1, sang Task 2, quay lại, tải lại trang: chữ còn nguyên.
- Rời tab: cảnh báo hiện đúng số lần như trước. Hết giờ: tự nộp như trước.
- Một Task lỗi chấm: Task kia vẫn hiện và có nút thử lại.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/full-test-proctor-violation-reducer.test.ts \
  test/app-flow-store-full-test-session.test.ts test/grading-in-progress-overlay-classes.test.ts \
  test/grading-teacher-framing-copy.test.ts test/grading-failure-copy.test.tsx test/use-wait-telemetry.test.ts \
  src/app/components/full-test-overall-band.test.ts src/app/components/full-test-result-display.test.ts
```

## Chuỗi mã nguồn phải giữ

`ResizablePanelGroup`, `readOnly={isSubmitting}`, `GradingInProgressOverlay`, `useOpenEditor([sentTask1, sentTask2])`, `useWaitTelemetry("full-test"`; không có `gradingFullTest`. 
Trong giao diện, e2e tìm theo vai trò và chữ, nên giữ:

- Tiêu đề "Task 1", "Task 2"; ô soạn có tên chứa "Task 1", "Task 2"; nhóm nút tên "Task 1 / Task 2"; "N từ" (mỗi chuỗi chỉ xuất hiện **một** lần).
- Nút "Nộp bài Full Test"; hộp `alertdialog` có "XIN HÃY QUAY LẠI BÀI LÀM" và nút "Quay lại bài làm".
- Khi đang nộp chỉ có **một** phần tử `role="status"`: `alert` của pha 02 cũng dùng vai trò này.
- Kết quả: tiêu đề "Kết quả Full Test", "Trung bình", tab "Task 2", "Bài viết có chú thích", "Không có bài làm"; mỗi lúc chỉ một `tabpanel` hiện.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Hộp thoại hay sheet mới làm trình giám sát tưởng người thi rời trang | Mở mọi hộp trong phiên thi, số cảnh báo không tăng | Bỏ thành phần gây mất focus |
| Ô soạn dựng lại khi chuyển Task | Tiêu chí 2 | Giữ cấu trúc hiện tại |
| Hai khối kết quả chen nhau ở 1536 | Ảnh 1536 | Khối kết quả chia cột theo khối chứa (pha 06) |

## Rollback

Revert commit của pha; không ảnh hưởng dữ liệu bài.

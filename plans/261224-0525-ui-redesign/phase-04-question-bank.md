---
phase: 4
title: "Kho đề, đề tự chọn, thiết lập Full Test"
status: pending
depends_on: [3]
---

# Pha 04 — Kho đề

## Mục tiêu

Trang `/questions` theo prototype, chỉ dùng dữ liệu app đã có, dùng được trên điện thoại để xem đề.

Đặc tả: [mục 3.2](design-spec.md#32-kho-đề-routes_appquestionstsx-question-selectiontsx).

## File Ownership

**Tạo** (trong `src/app/components/`): `question-stats-strip.tsx`, `question-preview-dialog.tsx`; `test/question-stats-strip.test.tsx`

**Sửa**
- `src/routes/_app/questions.tsx`
- `src/app/components/{question-selection,custom-question-setup,custom-question-essay-upload,custom-question-prompt-image-input,full-test-setup,full-test-setup-parts}.tsx`
- `src/i18n/locales/{vi,en}/questions.json`

`quota-blocked-view`, `essay-length-notice` và `grading-in-progress-overlay` xuất hiện ở đây nhưng thuộc pha 05: chỉ dùng, không sửa.

## Các bước

1. `PageHeader` với nút "Viết đề của bạn" mở `/questions?tab=custom` (không trỏ `/submit/custom`).
2. Dải số liệu 3 ô: lượt chấm (3 mức), band mục tiêu, tiêu chí lỗi nhiều nhất. Dùng các query có sẵn. Mỗi ô tự xử lý tải, lỗi, chưa có dữ liệu; lỗi ở một ô không làm hỏng danh sách đề. Không có ô streak.
3. Bốn tab, chip lọc có `aria-pressed`, lưới 3/2/1 cột, ảnh thu nhỏ Task 1, phân trang 12 đề. Giữ tham số URL hiện tại.
4. Điện thoại và iPad dọc (`useProductDeviceState`): "Bắt đầu viết" đổi thành "Xem đề" mở hộp thoại đủ đề và ảnh, kèm câu hướng dẫn mở trên máy phù hợp. Tab Full Test hiện cùng câu này.
5. Đề tự chọn: khung 780; giữ giới hạn 10 MB, loại file, việc chọn file ẩn ô dán bài. Chuyển chữ viết cứng sang i18n.
6. Thiết lập Full Test: hai bước, giữ "cặp ngẫu nhiên", cảnh báo lượt chấm, nội quy, Mèo strict 64.

## Tiêu chí nghiệm thu

- Không có ô tìm kiếm, lọc đã làm hay streak.
- Tài khoản mới (chưa bài, chưa mục tiêu): không có số 0 gây hiểu lầm; có "Đặt mục tiêu" dẫn tới Hồ sơ; ô tiêu chí ẩn.
- Hết lượt: ô lượt chấm nêu giờ mở lại.
- Ở 390px không cuộn ngang; nút "Xem đề" hoạt động; đổi tab, dạng, trang vẫn đúng URL.
- Chấm đề tự chọn bằng dán bài và bằng file vẫn chạy như cũ.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/question-stats-strip.test.tsx test/grading-in-progress-overlay-classes.test.ts \
  test/grading-failure-copy.test.tsx test/grading-teacher-framing-copy.test.ts test/i18n-locale-parity.test.ts
```

## Chuỗi mã nguồn phải giữ

- `questions.tsx` còn dùng `GradingInProgressOverlay` và không có `fullPage`.
- `custom-question-setup.tsx` còn `useOpenEditor(uploadedFile ? [] : [content])`.
- e2e Full Test tìm: tiêu đề "Thi thử IELTS Writing đủ 2 phần", "Full Test ngẫu nhiên", "Hệ thống chọn ngẫu nhiên một đề cho mỗi task.", "Xác nhận đề thi", nút "Random lại", "Bắt đầu Full Test".
- Nút chấm đề tự chọn dùng khoá `customQuestion.gradingCta` có sẵn.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Query tiến bộ chậm làm nhảy trang | Khung chờ đúng chiều cao | Skeleton cố định |
| Cảm ứng laptop bị coi là điện thoại | Thử 1366 cảm ứng ngang | Dùng đúng hàm trạng thái có sẵn, không viết điều kiện mới |
| Đề có ảnh hỏng | Hộp thoại xem đề | Giữ chữ đề, hiện chỗ trống có nhãn |

## Rollback

Revert commit; không ảnh hưởng pha khác ngoài thứ tự ở pha 12.

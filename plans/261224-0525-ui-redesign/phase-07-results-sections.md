---
phase: 7
title: "Kết quả: logic, viết lại, chia sẻ, chi tiết bài"
status: pending
depends_on: [6]
---

# Pha 07 — Kết quả, các mục còn lại

## Mục tiêu

Hoàn tất trang kết quả và trang chi tiết bài.

Đặc tả: [mục 3.4](design-spec.md#34-kết-quả-routes_appresultstsx-gradingresultstsx) dòng 10–13, [mục 4](design-spec.md#4-các-màn-prototype-không-có) dòng "Chi tiết bài".

## File Ownership

**Sửa**
- `src/routes/_app/submissions.$submissionId.tsx`
- `src/app/components/{grading-logic-analysis-section,grading-sentence-corrections-section,grading-paragraph-feedback-section,grading-full-essay-rewrite-section,grading-highlighted-rewrite,grading-upgraded-score-summary,rewrite-progress-panel,share-submission-dialog,submission-detail-view}.tsx`
- `src/i18n/locales/{vi,en}/results.json` (nhận từ pha 06)

**Không sửa:** `shared-comments-section.tsx`, `routes/shared.$shareToken.tsx` (pha 14), `grading-rewrite-section-display-model.ts`.

## Các bước

1. Bảng logic dưới hai cột; điện thoại thành thẻ xếp dọc.
2. Sửa câu và nhận xét đoạn: thẻ mới, vẫn ẩn với Task 2.
3. Bài viết lại: đủ các trạng thái đang tạo, xong, lỗi, thử lại; band sau nâng cấp; tiến độ `role="status"`.
4. Hộp thoại chia sẻ theo component mới; giữ nguyên lời gọi tạo và thu hồi liên kết.
5. Chi tiết bài: nút về Lịch sử, trạng thái chưa có kết quả, chuyển chữ tiếng Anh sang i18n.

## Tiêu chí nghiệm thu

- Cả 4 trạng thái của bài viết lại hiển thị đúng với dữ liệu giả lập.
- Bài đang chấm hoặc chấm lỗi mở từ Lịch sử có câu giải thích và lối quay lại.
- Tạo, sao chép, thu hồi liên kết chia sẻ chạy như cũ.
- Sao chép bài viết lại vẫn cho chữ thuần.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/grading-full-essay-rewrite-section.test.tsx \
  test/grading-logic-analysis-section.test.tsx test/grading-results-paragraph-feedback.test.tsx \
  test/grading-rewrite-section-display-model.test.ts test/grading-collocation-highlight-segments.test.ts \
  test/share-result-actions-visibility.test.ts test/use-wait-telemetry.test.ts
```

## Chuỗi mã nguồn phải giữ

`useWaitTelemetry("rewrite"` trong `grading-full-essay-rewrite-section.tsx`.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Đổi JSX làm dừng việc hỏi trạng thái bài viết lại | Giả lập trạng thái đang tạo rồi xong | Không đổi hook, chỉ đổi phần hiển thị |
| Nhãn collocation trong bài viết lại mất màu ở bản tối | Ảnh pha 12 | Dùng token brand-soft |

## Rollback

Revert commit; pha 08 phải revert trước nếu đã làm.

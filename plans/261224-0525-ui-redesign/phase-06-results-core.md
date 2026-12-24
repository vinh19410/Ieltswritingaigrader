---
phase: 6
title: "Kết quả: khung, band, bài đánh dấu, lỗi"
status: pending
depends_on: [3]
---

# Pha 06 — Kết quả, phần khung

## Mục tiêu

Phần trên của trang kết quả: thanh cố định, thanh nhảy mục, hero band, hai cột "bài" và "lỗi". Dùng chung cho trang kết quả, chi tiết bài, chia sẻ, Full Test và admin.

Đặc tả: [mục 3.4](design-spec.md#34-kết-quả-routes_appresultstsx-gradingresultstsx), dòng 1–9; [mục 5](design-spec.md#5-tiếp-cận).

## File Ownership

**Tạo:** `src/app/components/results-jump-bar.tsx`, `test/results-core-layout.test.tsx`

**Sửa**
- `src/routes/_app/results.tsx`
- `src/app/components/{GradingResults,grading-results-sticky-header,grading-results-score-sections,radial-score-display,score-delta-card,quota-usage-banner,grading-word-count-warning-banner,grading-strengths-summary-section,grading-criteria-inline-errors,grading-sub-criteria-grid,essay-annotation-view,results-back-button}.tsx`
- `src/app/components/grading-results-feedback-sections.tsx`
- `src/app/components/essay-annotation-view.test.ts`
- `src/i18n/locales/{vi,en}/results.json` (bàn giao cho pha 07)

**Không sửa:** `grading-band-color.ts` (còn dùng cho bản in PDF), `grading-annotation-selection.ts`, `grading-criterion-tab-values.ts`, `grading-results-inline-error-items.ts`, `share-url-helpers.ts`.

## Các bước

1. Thứ tự khối theo bảng 3.4. Chừa đúng vị trí cho các khối của pha 07, vẫn hiện bản cũ của chúng.
2. Hero: vòng 84px, band tổng dùng `--primary`; 4 thẻ tiêu chí là nút, bấm thì chuyển tab lỗi. Tái dùng trạng thái tab đang có trong `GradingResults`, không tạo trạng thái thứ hai.
3. Câu mẫu của Mèo Cam theo tiêu chí thấp nhất, từ i18n; bằng điểm nhau thì lấy theo thứ tự TR, CC, LR, GRA. Không viết như nhận xét riêng của giáo viên. `embedded` và `readOnly` không hiện Mèo.
4. Hai cột từ 1024 (1.02/0.98), dưới đó một cột. Trong `embedded` (Full Test 2 cột từ 1536) chia cột theo **bề rộng khối chứa** (`@container`), không theo cửa sổ.
5. Lỗi đánh dấu: `role="button"`, `tabIndex`, Enter/Space, `aria-label`; bấm hai chiều cuộn và chuyển focus. Tôn trọng giảm chuyển động.
6. Thẻ lỗi có nhãn chữ "Gốc" và "Sửa". Chuyển chuỗi viết cứng sang `results.json`.
7. Thanh nhảy mục ẩn liên kết của mục không có dữ liệu.

## Lưu ý từ pha trước

- Ô mã tiêu chí "LR" (`grading-results-score-sections.tsx`, chữ trắng cỡ nhỏ trên `bg-criterion-lr-solid`) chỉ đạt tương phản 3.19. Đổi sang cặp màu đạt ≥ 4.5 ở cả hai chế độ và thêm vào `test/theme-tokens.test.ts` nếu là cặp mới.

## Tiêu chí nghiệm thu

- Kết quả Task 1, Task 2, bài cũ thiếu điểm mạnh, bài không lỗi, bài dưới số từ: đều không vỡ, không có khối rỗng.
- Bấm lỗi trong bài mở đúng tab và thẻ; chiều ngược lại cũng đúng, bằng chuột và bàn phím.
- Chỉ hiện "so với bài trước" khi có `previousResult`.
- 390px: 4 tiêu chí 2×2, tab cuộn ngang, trang không cuộn ngang.
- Chi tiết bài của admin vẫn đọc được.

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/results-core-layout.test.tsx test/grading-results-paragraph-feedback.test.tsx \
  test/grading-results-criterion-tab-navigation.test.ts test/grading-annotated-essay-empty-state.test.tsx \
  test/grading-sub-criteria-grid.test.tsx test/result-actions-section.test.tsx \
  test/share-result-actions-visibility.test.ts test/grading-band-color.test.ts \
  test/grading-results-inline-error-items.test.ts src/app/components/essay-annotation-view.test.ts
```

## Chuỗi mã nguồn phải giữ

- `GradingResults.tsx`: các dòng import đang bị test đọc, điều kiện `question?.task !== "task2"`, không thêm `subCriteria`.
- Nút "Viết lại" và "Nộp bài khác" trong `ResultActionsSection`.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Cột dính (sticky) bị cắt vì khối cha có `overflow` | Cuộn trang ở 1024 và 1440 | Giới hạn `overflow-x-hidden` ở khung, thử lại |
| Focus nhảy khi mở trang | Vào thẳng `/results` | Chỉ chuyển focus sau thao tác của người dùng |
| Lỗi chồng nhau trong cùng đoạn chữ | Dữ liệu mẫu có hai lỗi giao nhau | Giữ mô hình đoạn hiện có, chỉ đổi lớp và thuộc tính |

## Rollback

Revert commit; revert pha 07 và 08 trước nếu đã làm.

---
phase: 5
title: "Phòng viết"
status: pending
depends_on: [3]
---

# Pha 05 — Phòng viết

## Mục tiêu

Phòng viết ba cột theo prototype, không đổi luồng nộp, chấm, hết lượt hay sửa bài. Đây là màn người học mất nhiều nhất nếu hỏng: bài chưa nộp không được lưu.

Đặc tả: [mục 3.3](design-spec.md#33-phòng-viết-routes_fullscreensubmitquestionidtsx-essaysubmissiontsx).

## File Ownership

**Sửa**
- `src/app/components/EssaySubmission.tsx`
- `src/app/components/essay-submission/` : `collocation-groups-view`, `collocation-suggestions-panel`, `essay-submit-action`, `structured-essay-form`, `writing-guide-panel`, `writing-guide-section-primitives`, `writing-guide-section-views`, `writing-guide-task1-section-views`, `writing-timer`, `zoomable-image-dialog` (`.tsx`), `essay-submission-layout.ts`
- `src/app/components/{grading-in-progress-overlay,grading-results-skeleton,essay-length-notice,quota-blocked-view}.tsx`
- `src/i18n/locales/{vi,en}/studio.json`

**Không sửa:** `routes/_fullscreen/submit.$questionId.tsx` (auth sở hữu), `use-grading-submission.ts`, `open-draft.ts`, `zoom-transform-helpers.ts`.

## Các bước

1. Bố cục từ 1024: giữ `ResizablePanelGroup` 22/56/22, đề tự chọn 22/78, `@container/guide`. Thêm ẩn/hiện cột bằng `collapsible`.
2. Dưới 1024: hai nút "Dàn ý" và "Collocation" mở `ui/sheet`. Ô soạn **không được gỡ khỏi màn** khi mở sheet hoặc đổi bề rộng cửa sổ.
3. Khung soạn: 4 phần trên một "tờ giấy", chữ serif 16/1.85, đếm từ tổng và từng phần, `lang="en"`.
4. Đồng hồ: danger từ 5 phút; `role="timer"`, chỉ đọc ở 5 phút, 1 phút, hết giờ. Không có tạm dừng.
5. Giữ công tắc bài mẫu, chọn task khi chưa có đề, cảnh báo độ dài, hộp thoại hết giờ, chế độ sửa bài.
6. Collocation vẫn sao chép, báo "Đã sao chép". Không hiện "đã lưu nháp" ở bất kỳ đâu.
7. Màn chờ chấm, khung chờ kết quả, hết lượt: theo token mới, không che mất bài đang viết.
8. A−/A+: chỉ làm nếu các mục trên đã xong; không thì ghi vào "Để sau".

## Tiêu chí nghiệm thu

- Gõ ở cả 4 phần, thu nhỏ cửa sổ từ 1440 xuống 900 rồi mở lại: chữ còn nguyên.
- Nộp lỗi mạng: bài còn nguyên và có câu lỗi đúng như cũ. Nộp thành công: sang kết quả.
- Dưới 50 từ, đang xem bài mẫu, hết lượt: nút nộp khoá và có lý do bằng chữ.
- Dùng được chỉ bằng bàn phím theo thứ tự ở mục 5 của đặc tả.
- Phóng to biểu đồ Task 1 chạy ở phòng viết và ở admin (dùng chung component).

## Lệnh kiểm tra

```bash
cd apps/web && node --import tsx --test test/essay-submission-layout.test.ts test/grading-in-progress-overlay-classes.test.ts \
  test/essay-editor-submit-lock.test.tsx test/grading-failure-copy.test.tsx test/web-toaster-feedback.test.tsx \
  test/use-wait-telemetry.test.ts test/writing-guide-labeled-hint-wrap.test.ts \
  test/writing-guide-panel-zoom-dialog.test.tsx test/zoom-transform-helpers.test.ts
```

## Chuỗi mã nguồn phải giữ trong `EssaySubmission.tsx`

- **Có:** `readOnly={isGrading || isSampleMode}`, `disabled={isFetchingSample || isGrading}`, `GradingResultsSkeleton`, `useOpenEditor([essayContent])`, `useWaitTelemetry("grading"`, `submitBlockedReason = isSampleMode ? t('sampleModeSubmitHint')`, `blockedReason={submitBlockedReason}`.
- **Không có:** `isXl`, `min-width: 1280px`.
- Lớp phủ chờ chấm: giữ `inset-0`, `backdrop-blur`, `z-50` theo test. Dàn ý: giữ `@min-[272px]/guide:*`, `@container/guide h-full`, `min-w-0 break-words`, `flex flex-wrap items-center gap-2`.

## Failure modes

| Lỗi | Cách phát hiện | Xử lý |
| --- | --- | --- |
| Hai cây giao diện (rộng/hẹp) làm ô soạn dựng lại, mất chữ | Tiêu chí 1 | Một ô soạn duy nhất; chỉ cột phụ đổi chỗ |
| Sheet giữ focus làm phím gõ mất | Đóng sheet, gõ tiếp | Trả focus về nút mở |
| Lớp phủ che nút khi chấm xong | Thử lỗi và thành công | Giữ điều kiện hiển thị cũ |

## Rollback

Revert commit của pha. Pha 08 phụ thuộc kiểu khung soạn, phải revert trước nếu đã làm.

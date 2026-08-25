---
title: "Phase 1: Grading in-progress overlay UX"
phase: 1
status: todo
priority: P1
effort: "0.5 ngày"
dependencies: []
---

# Phase 1: Grading in-progress overlay UX

## Overview

Thay overlay chặn mù + spinner tĩnh bằng UI có tiến trình, skeleton bố cục kết quả, thông điệp giai đoạn, và ước lượng thời gian cụ thể — biến 20-30s chờ mù thành chờ có ngữ cảnh.

## Requirements

- Progress bar tiệm cận: chạy nhanh 0→30% trong 5s, chậm dần, dừng ở ~92% cho tới khi có response
- 4 thông điệp giai đoạn xoay vòng (~6-7s mỗi cái): "Đang đọc bài viết…" → "Đang chấm Task Response…" → "Đang phân tích ngữ pháp & từ vựng…" → "Đang tổng hợp nhận xét…"
- Fallback message sau 45s: "Bài dài hơn bình thường, đang hoàn tất…"
- Hiển thị ước lượng: "Thường mất khoảng 30 giây"
- Bỏ overlay `backdrop-blur` phủ toàn trang; giữ essay hiển thị (mờ nhẹ) + skeleton của layout kết quả bên dưới
- Bỏ thông điệp cảnh báo "Vui lòng không tắt màn hình hoặc đóng trang"
- Tất cả copy dùng i18n (vi + en)

## Architecture

- Component `GradingInProgressOverlay` được refactor thành:
  - `useGradingProgressPhases()` — hook nội bộ điều phối progress + phase message theo timer
  - `<GradingResultsSkeleton />` — skeleton reuse khung `GradingResults` (band cards, feedback sections)
- Overlay không còn `backdrop-blur` phủ trắng. Trước khi bỏ pointer lock: `StructuredEssayForm readOnly={isGrading || isSampleMode}`, disable sample toggle, disable Submit. Hiện tại `readOnly={isSampleMode}` only (`EssaySubmission.tsx:421`).
- Callers bắt buộc: `EssaySubmission.tsx:324`, `full-test-session.tsx:171` (đang unmount editor khi `isSubmitting`), `questions.tsx:44` (`fullPage` custom grading).

## Related Code Files

- Modify: `apps/web/src/app/components/grading-in-progress-overlay.tsx`
- Modify: `apps/web/src/i18n/locales/vi/submission.json`
- Modify: `apps/web/src/i18n/locales/en/submission.json` (nếu tồn tại)
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (readOnly + skeleton dưới essay)
- Modify: `apps/web/src/app/components/full-test-session.tsx` (không unmount editor; overlay progress + essay mờ)
- Modify: `apps/web/src/routes/_app/questions.tsx` (bỏ fullPage blur; cùng progress UI)
- Create: `apps/web/src/app/components/grading-results-skeleton.tsx`
- Create: `apps/web/src/app/components/use-grading-progress-phases.ts`

## Implementation Steps

1. Tạo `use-grading-progress-phases.ts` — trả về `{progress, currentPhase, isOverdue}` từ `startedAt` timestamp; formula: `progress = 92 * (1 - exp(-elapsed/12))`, phase index = `min(3, floor(elapsed/7))`, `isOverdue = elapsed > 45`
2. Tạo `grading-results-skeleton.tsx` — khung skeleton của band cards + feedback panels (dùng `<Skeleton />` primitive có sẵn hoặc `bg-muted animate-pulse` blocks)
3. Refactor `grading-in-progress-overlay.tsx`: thêm progress bar (Tailwind `<div class="h-1.5 bg-primary" style="width: ${progress}%">`), phase text, overdue fallback
4. Sửa i18n `submission.json`: thêm keys `gradingPhases.reading`, `.taskResponse`, `.grammarLexis`, `.finalizing`, `.overdue`, `.estimateSeconds`, bỏ hoặc chỉnh key cảnh báo cũ
5. `EssaySubmission.tsx`: `readOnly={isGrading || isSampleMode}`; khi `isGrading` render skeleton dưới essay. Skeleton là wait-state trên route submit — `useGradingSubmission` navigate `/results` khi xong, không swap in-place sang `GradingResults`.
6. `full-test-session.tsx`: giữ essay visible khi `isSubmitting` (bỏ unmount `ResizablePanelGroup`); overlay/header progress thay blur phủ.
7. `questions.tsx`: thay `fullPage` blur bằng cùng progress UI.
8. Reduced-motion: progress bar không animate khi `prefers-reduced-motion` (cập nhật rời 500ms).

## Success Criteria

- [x] Overlay hiển thị progress bar tiệm cận đúng công thức (test bằng setInterval + snapshot)
- [x] Phase message đổi đúng lịch mỗi ~7s
- [x] Sau 45s vẫn chưa xong → hiện fallback message
- [x] Không còn overlay phủ full-page trên 3 callers; essay vẫn thấy được khi đang chấm
- [x] Editor không sửa được lúc `isGrading` (readOnly prop, không dựa overlay)
- [x] Skeleton hiện đúng số vùng band cards + panels theo `GradingResults` thật
- [x] i18n vi/en đủ keys, không hardcode string
- [x] `prefers-reduced-motion: reduce` được tôn trọng

## Risk Assessment

- **Rủi ro**: progress đứng ở 92% khi thực tế trả nhanh (~15s) → mismatch cảm nhận. **Mitigate**: khi response về, animate progress 92→100% trong 300ms trước khi swap sang kết quả.
- **Rủi ro**: skeleton lệch bố cục kết quả thật → nhấp nháy khi hoán đổi. **Mitigate**: dùng cùng grid/spacing tokens; kiểm mắt bằng dev tools trước khi ship.
- **Assumption có thể vỡ**: p90 thực tế < 45s. Nếu telemetry (Phase 5) cho thấy p90 > 45s, tăng ngưỡng overdue và thêm phase message thứ 5 ("Đang hoàn thiện…").

<!-- Updated: Validation Session 1 - overlay callers + readOnly lock + skeleton is wait-state -->

---
title: "Phase 2: Rewrite loading UX (re-scoped)"
phase: 2
status: todo
priority: P2
effort: "1-2 giờ"
dependencies: [1]
---

# Phase 2: Rewrite loading UX (re-scoped)

## Overview

**Re-scoped sau kongming review.** Tiền đề gốc ("prefetch để rewrite tức thì khi user mở section") không đúng: `GradingFullEssayRewriteSection` mount cùng `GradingResults` tại [GradingResults.tsx:217](apps/web/src/app/components/GradingResults.tsx) và `useQuery` bên trong ([grading-full-essay-rewrite-section.tsx:53-68](apps/web/src/app/components/grading-full-essay-rewrite-section.tsx)) đã tự fetch on mount với `enabled: shouldFetchRewrite(...)` — thực tế rewrite request đã bắn ngay khi kết quả chấm hiện. Prefetch thêm sẽ là no-op (và với `retry: false, retryOnMount: false`, prefetch fail còn đóng băng error state trong cache).

Phase này giờ tập trung vào cải thiện loading state của rewrite section: thay text tĩnh "Đang tạo bài viết cải thiện..." bằng progress + phase message tái dùng từ Phase 1.

## Requirements

- Tái dùng hook `useGradingProgressPhases` từ Phase 1 (hoặc phiên bản mono-phase message)
- Rewrite loading state hiển thị progress bar tiệm cận + message xoay vòng cho ~30s expected wait
- Message giai đoạn dành riêng cho rewrite: "Đang phân tích bài viết…" → "Đang nâng band…" → "Đang viết lại bài chuẩn…" → "Đang hoàn thiện…"
- Fallback overdue sau 45s
- i18n vi/en đầy đủ

## Architecture

- Trong `grading-full-essay-rewrite-section.tsx`, khi `requestView.showLoading === true`, thay block `<p>Đang tạo bài viết cải thiện...</p>` bằng `<RewriteProgressPanel />` component mới
- `<RewriteProgressPanel />` gọi `useGradingProgressPhases({ startedAt, phaseKeys: ['analyzing','upgrading','writing','finalizing'] })` — hook nhận danh sách phase keys để reuse cho cả grading và rewrite

## Related Code Files

- Modify: `apps/web/src/app/components/use-grading-progress-phases.ts` (từ Phase 1) — accept `phaseKeys` param
- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Create: `apps/web/src/app/components/rewrite-progress-panel.tsx`
- Modify: `apps/web/src/i18n/locales/vi/submission.json` + `en/submission.json`

## Implementation Steps

1. Đợi Phase 1 land hook `useGradingProgressPhases`
2. Refactor hook nhận `phaseKeys: string[]` — mỗi key resolve i18n
3. Tạo `rewrite-progress-panel.tsx`: skeleton của khối rewrite (giữa card, dùng progress bar + phase message)
4. Ghi lại `startedAt` khi `isFetching` chuyển true → false false không mất giá trị (dùng `useRef` capture lần đầu)
5. Thêm i18n keys `rewritePhases.analyzing`, `.upgrading`, `.writing`, `.finalizing`, `.overdue`, `.estimateSeconds`
6. Xóa text tĩnh "Đang tạo bài viết cải thiện..."

## Success Criteria

- [ ] Rewrite loading state có progress bar + phase message thay text tĩnh
- [ ] `useGradingProgressPhases` hook reuse cho cả grading và rewrite (không copy-paste logic)
- [ ] Fallback overdue message hiện sau 45s
- [ ] i18n đủ keys vi/en

## Risk Assessment

- **Rủi ro**: rewrite cache-hit → không loading → không thấy progress. **Mitigate**: đúng hành vi mong muốn (cache-hit là instant), không cần progress.
- **Rủi ro**: refetch (retry button) reset `startedAt` không đồng bộ. **Mitigate**: reset ref khi `refetch` bấm.
- **Signal replan**: nếu Phase 1 hook không dễ tổng quát hoá, chấp nhận duplicate 1 hook chuyên rewrite (KISS > DRY khi phức tạp hoá logic).

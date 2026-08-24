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
- Rewrite loading: progress bar tiệm cận + message xoay vòng; ước lượng "~45-60 giây" (không phải 30s)
- Fallback overdue sau **75s** (`REWRITE_WALL_BUDGET_MS = 90_000` tại `grading-rewrite-generation.ts:21-22`)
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
4. `startedAt` reset mỗi lần `isFetching` chuyển false→true (mount fetch và retry). Không giữ timestamp lần đầu.
5. i18n keys `rewritePhases.*` + xóa text tĩnh "Đang tạo bài viết cải thiện..."

## Success Criteria

- [x] Rewrite loading state có progress bar + phase message thay text tĩnh
- [x] `useGradingProgressPhases` hook reuse cho cả grading và rewrite (không copy-paste logic)
- [x] Fallback overdue message hiện sau 75s
- [x] i18n đủ keys vi/en

## Risk Assessment

- **Rủi ro**: rewrite cache-hit → không loading → không thấy progress. **Mitigate**: đúng hành vi mong muốn (cache-hit là instant), không cần progress.
- **Rủi ro**: refetch (retry button) reset `startedAt` không đồng bộ. **Mitigate**: reset ref khi `refetch` bấm.
- **Signal replan**: nếu Phase 1 hook không dễ tổng quát hoá, chấp nhận duplicate 1 hook chuyên rewrite (KISS > DRY khi phức tạp hoá logic).

<!-- Updated: Validation Session 1 - rewrite overdue 75s; reset startedAt per fetch -->

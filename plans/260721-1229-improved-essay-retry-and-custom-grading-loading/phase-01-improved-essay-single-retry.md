---
phase: 1
title: "Single retry cho Bài viết cải thiện"
status: completed
priority: P2
effort: "2h"
dependencies: []
---

# Phase 1: Single retry cho Bài viết cải thiện

## Context Links

- Plan: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260721-1229-improved-essay-retry-and-custom-grading-loading/plan.md`
- Current request/query UI: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Existing pure display model/tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-rewrite-section-display-model.ts`, `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/grading-rewrite-section-display-model.test.ts`

## Overview

Giới hạn retry của endpoint rewrite theo vòng đời `submissionId`: lỗi lần đầu cho retry thủ công một lần; trong lúc retry chỉ hiện loading; lỗi lần hai giữ thông báo lỗi nhưng không cho retry thêm.

## Requirements

### Functional

- Giữ **query-level** `retry: false` (global queries default `retry: 1` — không được bỏ override).
- Đặt `retryOnMount: false` (bắt buộc): error + no data vẫn auto-load lại khi remount nếu chỉ tắt `refetchOnMount`.
- Cũng set `refetchOnMount`, `refetchOnWindowFocus`, `refetchOnReconnect` = `false`.
- Retry budget: tối đa 2 attempts (1 initial + 1 manual). Derive `canRetry` từ React Query `failureCount` (sống theo `queryKey`/`submissionId`) — không chỉ `useState` local reset khi unmount.
- Lỗi lần đầu (`failureCount === 1` sau settle): hiển thị `Thử lại`.
- Click retry: sync `useRef` guard + disable khi `isFetching || !canRetry`; rồi `refetch()`.
- Request chrome: `isFetching` → spinner; `isError && !isFetching` → error (+ button nếu canRetry). **Không** unmount content từ display model khi có `fullEssayRewrite`.
- Lỗi lần hai (`failureCount >= 2`): terminal, không nút.
- Shared viewer (`!submissionId`): `canRetry` luôn false; không fetch.
- Double-click trong cùng frame → đúng một request.

### Non-functional

- Không đổi endpoint, cache key, `staleTime`, response model hoặc cached rewrite fallback.
- Loading/error giữ ngữ nghĩa accessibility hiện có.
- UI-only retry limit; backend quota cost của rewrite out of scope.

## Architecture

```text
POST rewrite (retry:false, retryOnMount:false)
  ├─ isFetching → spinner chrome; content still shows if display model has rewrite
  ├─ success → render endpoint data
  └─ error + failureCount < 2 → error + Retry button
       └─ click (ref guard) → isFetching → spinner chrome
            ├─ success → render endpoint data
            └─ failureCount >= 2 → terminal error, no button
```

Đặt policy request chrome trong pure helper của `grading-rewrite-section-display-model.ts` (`loading`, `showError`, `canRetry`); component nối helper với `isFetching`/`isError`/`failureCount` + ref guard.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Modify: `apps/web/src/app/components/grading-rewrite-section-display-model.ts`
- Modify: `apps/web/test/grading-rewrite-section-display-model.test.ts`

## Implementation Steps

1. Thêm pure request-view helper + test matrix: initial loading, first error, retry fetching, second error, no-submissionId, content-present-while-fetching.
2. Trong `GradingFullEssayRewriteSection`, lấy `isFetching`, `failureCount` (hoặc `errorUpdateCount`/`fetchFailureCount` tương đương RQ v5), `isError`, `refetch`.
3. Handler: nếu `!canRetry` hoặc ref guard set → return; set ref rồi `refetch()`.
4. Render: content từ display model khi có; chrome loading khi `isFetching`; error khi `isError && !isFetching`; button khi `canRetry`.
5. Query options: `retry: false`, `retryOnMount: false`, `refetchOnMount/WindowFocus/Reconnect: false`, `staleTime: Infinity`.
6. Verify shared viewer, partial cache + error, remount after terminal error (failureCount persists → no button).

## Todo

- [ ] Pure helper mô tả retry view state.
- [ ] State/guard giới hạn một retry theo `submissionId`.
- [ ] Loading và terminal error rendering đúng thứ tự.
- [ ] Unit tests và typecheck pass.

## Success Criteria

- [ ] Một lỗi ban đầu có đúng một nút retry.
- [ ] Retry đang chạy hiển thị loading chrome; không nút/error; content cache vẫn hiện nếu có.
- [ ] Lỗi sau retry không còn nút; remount cùng `submissionId` vẫn terminal (failureCount).
- [ ] `retryOnMount: false` + không auto-refetch lifecycle.
- [ ] Retry thành công render `fullEssayRewrite`, collocations và metadata endpoint.
- [ ] `pnpm exec tsx --test apps/web/test/grading-rewrite-section-display-model.test.ts` pass.

## Risk Assessment

| Risk | Impact | Mitigation |
|---|---|---|
| `isError` còn true trong lúc refetch | Error đè spinner | Gate chrome bằng `isFetching` |
| Remount sau error auto POST lại | Vượt 1 retry | `retryOnMount: false` + failureCount budget |
| Local-only retryConsumed reset | Nút hiện lại | Derive canRetry từ query failureCount |
| Double-click | 2 requests | Sync ref + disable button |
| Bỏ `retry: false` override | Auto retry + double cost | Checklist keep override |

<!-- Updated: Red Team 2026-07-21 - retryOnMount, failureCount, content chrome split -->

## Security Considerations

Không thêm dữ liệu/log nhạy cảm; vẫn dùng auth fetch và quota boundary hiện tại.

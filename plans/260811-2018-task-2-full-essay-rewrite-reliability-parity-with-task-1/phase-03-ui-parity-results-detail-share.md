---
phase: 3
title: "UI parity results / detail / share (thin)"
status: pending
priority: P2
effort: "2-4h"
dependencies: [2]
---

# Phase 3: UI parity results / detail / share (thin)

## Overview

UI path đã shared — phase này **không** “thêm section Task 2”. Chỉ polish/verify surfaces user chốt (results Task 2 lẻ, submission detail/history, share) để loading/error/cache replay rõ ràng, không silent empty khi có `submissionId`. **Không** coi UI-only là fix chính (Phase 2 mới là).

## Requirements

- Functional: results Task 2 với `submissionId` luôn mount card "So sánh & Cải thiện" (loading | error+retry | content) — verify, không ẩn theo task.
- Functional: submission detail dùng `gradingResult.submissionId` + cached rewrite fields từ API; complete cache → no forced re-fetch (`shouldFetchRewrite` false).
- Functional: share viewer: cached rewrite hiện; no cache → empty by design (no invent, no owner regenerate).
- Non-functional: không đổi public rewrite contract; không strip/add fields beyond presentational copy if needed.
- Non-functional: optional i18n polish for error strings if still hard-coded VI-only (keep scope tiny).

## Architecture

```
Results (live grade) → result.submissionId → fetch rewrite → persist (API)
Detail/history → getSubmissionForUser injects submissionId + getReplayableRewriteCache
Share → strip submissionId → only fullEssayRewrite/collocations if cached
```

Verify no task-conditional early return in `GradingFullEssayRewriteSection` / `GradingResults`.

## Related Code Files

- Read/verify: `apps/web/src/app/components/GradingResults.tsx`
- Read/verify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Read/verify: `apps/web/src/app/components/grading-rewrite-section-display-model.ts`
- Read/verify: `apps/web/src/app/components/submission-detail-view.tsx`
- Read/verify: `apps/api/src/submissions/submission-query-helpers.ts`
- Modify only if needed: error copy / loading chrome / i18n keys in rewrite section
- Tests: existing `grading-rewrite-section-display-model.test.ts`, submission detail helpers if touched

## Implementation Steps

1. Trace Task 2 results path: confirm `submissionId` present after grade; card mounts.
2. Trace detail: confirm API returns `submissionId` + rewrite cache fields when present; UI displays without blank card when incomplete (loading/error visible).
3. Trace share: no submissionId → null section without cache; with cache → content.
4. Only if UX gap: improve error message to surface retry clearly; optional map known API errors.
5. Do **not** add task2-specific UI branches or fake content.

## Success Criteria

- [ ] Manual/checklist: Task 2 results shows rewrite card states correctly.
- [ ] Detail/history with successful prior rewrite shows cached essay without unnecessary regenerate when metadata complete.
- [ ] Share without cache does not crash; with cache shows rewrite.
- [ ] No new task-gated hide for Task 2.

## Risk Assessment

- **Scope creep into redesign:** signal = large UI PR. Response: stop; stick to verify + minimal copy.
- **Masking 500 with optimistic empty success:** signal = hide error. Response: forbidden — keep error+retry.

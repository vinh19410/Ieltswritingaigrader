---
phase: 4
title: "Results & Integration"
status: completed
priority: P2
dependencies: [3]
---

# Phase 4: Results & Integration

## Overview

Build the `/full-test/results` page that displays both grading results side-by-side (or stacked on mobile). Handle partial results (one task graded, one failed) gracefully.

## Related Code Files

- Create: `apps/web/src/app/components/full-test-results.tsx`
- Modify: `apps/web/src/routes/_fullscreen/full-test.results.tsx`
- Read (no modify): `apps/web/src/app/components/GradingResults.tsx`

## Architecture

`<FullTestResults>` renders two `<GradingResults>` instances — one for Task 1, one for Task 2 — in a tab layout on mobile and side-by-side on desktop.

```
<FullTestResults>
  ├── Summary bar: Task 1 band + Task 2 band + average
  ├── <Tabs> (mobile) or two-column grid (desktop)
  │     ├── Task 1 tab → <GradingResults result={task1Result} ... />
  │     └── Task 2 tab → <GradingResults result={task2Result} ... />
  └── Footer: "Làm lại" (resetFullTest → /questions) | "Xem lịch sử" (→ /submissions)
```

## Implementation Steps

1. **Create `full-test-results.tsx`**:
   - Read `task1Result`, `task2Result`, `task1Question`, `task2Question` from store
   - Compute average band: `(task1Result.overallBand + task2Result.overallBand) / 2`, round to nearest 0.5
   - Summary banner at top: "Task 1: X.X | Task 2: X.X | Trung bình: X.X"
   - Use `<Tabs>` component from `ui/tabs` for mobile; on `lg:` screen, use `grid grid-cols-2 gap-6`
   - Pass `onNewEssay` to each `<GradingResults>` pointing to `resetFullTest` + navigate to `/questions`
   - Pass `onReviseEssay={undefined}` — revision is not supported in full-test mode for v1

2. **Handle partial results** (task1 graded, task2 failed):
   - If `task2Result` is null but `task1Result` exists, render only Task 1 result
   - Show an alert: "Không thể chấm Task 2. Vui lòng nộp lại bài Task 2 từ màn hình câu hỏi."
   - CTA: "Nộp lại Task 2" → navigate to `/submit/${task2Question.id}` (reuses normal flow)

3. **`resetFullTest` action**: Clear `task1Question`, `task2Question`, `task1Result`, `task2Result`, `fullTestTimerStartedAt` in store AND remove `localStorage` key `wb_full_test_start`. Called when user starts a new essay.

4. **Quota invalidation**: After the full-test grading request completes in phase 3, call `queryClient.invalidateQueries({ queryKey: ['quota'] })` once (already done in `useGradingMutation` — replicate the same pattern in the full-test submit handler).

## Success Criteria

- [x] Both task results rendered on `/full-test/results`
- [x] Average band computed and displayed
- [x] Mobile: tabs to switch between Task 1 and Task 2 results
- [x] Desktop: two-column layout
- [x] Partial result (task2 null) shows task1 only + retry CTA
- [x] "Làm lại" resets full-test state and returns to `/questions`
- [x] Quota cache invalidated after session completes

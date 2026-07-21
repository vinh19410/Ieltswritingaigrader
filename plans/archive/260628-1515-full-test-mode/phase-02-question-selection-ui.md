---
phase: 2
title: "Question Selection UI"
status: completed
priority: P1
dependencies: [1]
---

# Phase 2: Question Selection UI

## Overview

Add a "Full Test" tab to the `/questions` page. When selected, show a setup step where users choose between manually picking both questions or getting a random pair from the system. After selection, navigate to `/full-test`.

## Related Code Files

- Modify: `apps/web/src/app/components/question-selection.tsx`
- Create: `apps/web/src/app/components/full-test-setup.tsx`
- Modify: `apps/web/src/routes/_app/questions.tsx`

## Architecture

The questions page gains a third tab `"full-test"`. When active it renders `<FullTestSetup>` instead of the existing question list. `FullTestSetup` manages a local two-step wizard:

```
Step 0 (mode picker)
  ├── "Tự chọn đề" → step 1 (pick T1) → step 2 (pick T2) → confirm → start
  └── "Random"     → fetch random T1 + T2 → confirm preview → start
```

After confirming, call `setFullTestQuestions(t1, t2)` then navigate to `/full-test`.

## Implementation Steps

1. **Add "Full Test" tab** to `QuestionSelection` component:
   - Tab values: `"task1" | "task2" | "full-test"`
   - When `activeTask === "full-test"`, render `<FullTestSetup onStart={handleFullTestStart} />` instead of `QuestionTabContent`

2. **Create `full-test-setup.tsx`** with internal state `step: 'mode' | 'pick-task1' | 'pick-task2' | 'confirm'`:
   - **Mode step**: Two large option cards — "Tự chọn đề" and "Random (Hệ thống chọn)"
   - **Pick-task1 step**: Reuse `QuestionGrid` with `task=task1` — clicking a card sets `selectedTask1` and advances to pick-task2
   - **Pick-task2 step**: Same with `task=task2`
   - **Confirm step**: Show both selected questions' titles + "Bắt đầu Full Test" CTA
   - **Random path**: On selecting "Random", call `fetchWritingQuestions({ task: 'task1', limit: 20 })` and `fetchWritingQuestions({ task: 'task2', limit: 20 })` in parallel, pick one from each with `items[Math.floor(Math.random() * items.length)]`, jump straight to confirm step

3. **Update `questions.tsx` route**:
   - Add `validateSearch: (s) => ({ tab: s.tab === 'full-test' ? 'full-test' : undefined })` to the route definition
   - Pass `defaultTab={search.tab}` to `<QuestionSelection>` so the Full Test tab is pre-selected when arriving from the sidebar nav link
   - On start, call `setFullTestQuestions(t1, t2)`, set `fullTestTimerStartedAt` to `Date.now()` in store and `localStorage`, then `navigate({ to: '/full-test' })`

4. **Quota guard**: In `FullTestSetup`, read `quota.remaining` from `quotaQueryOptions`. If `remaining < 2`, show a blocking message instead of the mode picker: "Bạn cần ít nhất 2 lượt chấm để làm Full Test."

## Success Criteria

- [x] "Full Test" tab visible on `/questions`
- [x] Mode picker shows two options: manual and random
- [x] Manual path: user picks one Task 1 and one Task 2 question
- [x] Random path: questions are auto-assigned without user picking
- [x] Confirm step shows both question titles before starting
- [x] Quota < 2 shows blocking message
- [x] On start, store has `task1Question` and `task2Question` set, then navigates to `/full-test`

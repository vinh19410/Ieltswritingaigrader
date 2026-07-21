---
phase: 3
title: "Connect frontend Task 2 tab to API"
status: pending
priority: P1
effort: "20min"
dependencies: [1, 2]
---

# Phase 3: Connect frontend Task 2 tab to API

## Overview

Remove the Task 2 early-return guard in `question-selection.tsx`, enable API fetching with pagination and type filtering — same pattern already working for Task 1.

## Related Code Files

- Modify: `apps/web/src/app/components/question-selection.tsx`
- Modify: `apps/web/src/app/components/writing-questions.ts` (keep only as fallback constant)
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (remove "Đề mẫu" buttons + TASK_2_QUESTIONS import)

## Architecture

Task 2 tab will reuse the same `loadQuestions()` → `fetchWritingQuestions()` → `GET /writing-questions?task=task2` pipeline. Type filter buttons will show Task 2 essay types dynamically based on `TYPE_LABEL_MAP`.

## Implementation Steps

1. **Remove early return guard** in `loadQuestions`:
   - Delete line `if (task === "task2") return;` at `question-selection.tsx:50`

2. **Make type filter task-aware**:
   - Currently `ALL_TYPES = Object.keys(TYPE_LABEL_MAP)` shows all types regardless of task
   - Split into task-specific type lists or filter by task context:
     ```typescript
     const TASK1_TYPES = ['bar chart', 'line graph', 'pie chart', 'table', 'map', 'process', 'mixed'];
     const TASK2_TYPES = ['agree or disagree', 'discussion', 'causes, problems and solutions', 'advantages and disadvantages', 'two-part question', 'positive or negative development'];
     ```
   - Pass the correct list based on `activeTask`

3. **Enable pagination for Task 2**:
   - Remove condition `activeTask === "task1" && total > PAGE_SIZE` → change to `total > PAGE_SIZE`

4. **Update TabsContent for Task 2**:
   - Replace static `<QuestionGrid questions={TASK_2_QUESTIONS} .../>` with the same loading/error/grid/pagination pattern used in Task 1

5. **Add fallback for Task 2** (same pattern as Task 1):
   - Keep 3 items from `TASK_2_QUESTIONS` as `FALLBACK_TASK2_QUESTIONS` for when API is unreachable

6. **Remove "Đề mẫu" buttons from EssaySubmission.tsx**:
   <!-- Updated: Validation Session 1 - user confirmed removal of sample buttons -->
   - Remove `TASK_2_QUESTIONS` import from `EssaySubmission.tsx`
   - Remove the "Chọn đề mẫu" section (lines ~138-157) that renders quick-pick buttons
   - Users now always arrive via question selection, so these are redundant

7. **Clean up `writing-questions.ts`**:
   - Rename `TASK_2_QUESTIONS` to `FALLBACK_TASK2_QUESTIONS` (keep 3 items for API-down fallback)
   - Update import in `question-selection.tsx` accordingly

8. **Run typecheck and dev server**:
   ```bash
   pnpm run typecheck
   pnpm run dev
   ```

## Success Criteria

- [ ] Task 2 tab fetches questions from API on load
- [ ] Type filter shows Task 2 essay types (Agree/Disagree, Discussion, etc.)
- [ ] Pagination works when >12 questions
- [ ] Loading spinner shown during fetch
- [ ] Error state with fallback questions when API unavailable
- [ ] Selecting a Task 2 question navigates to essay submission correctly
- [ ] No regressions on Task 1 tab

## Risk Assessment

- Medium: UI refactor touches the main question selection flow
- Mitigation: fallback questions ensure UI never shows empty state even if API fails
- EssaySubmission "Đề mẫu" buttons removed per validation decision — no orphan references

# Phase 01: Update initial custom setup defaults

## Overview
Change only initial local state in the custom question setup component from Task 2 defaults to Task 1 defaults.

## Related Code Files
- Modify: `apps/web/src/app/components/custom-question-setup.tsx`

## Exact code changes
In `CustomQuestionSetup` initial state block:
1. Change `useState<WritingTaskType>("task2")` to initialize with `"task1"`.
2. Change `useState<EssayType>(DEFAULT_ESSAY_TYPE.task2)` to initialize with `DEFAULT_ESSAY_TYPE.task1`.
3. Change `useState<EssaySection[]>(getDefaultSections("task2"))` to initialize with `getDefaultSections("task1")`.

Do not change `handleTaskChange`; it already resets essay type and sections for either task.

## Success Criteria
- [ ] Initial UI highlights Task 1.
- [ ] Initial essay type is `bar chart`.
- [ ] Initial sections match Task 1 section shape.
- [ ] Task 2 switch still works.

## Unresolved questions
None.

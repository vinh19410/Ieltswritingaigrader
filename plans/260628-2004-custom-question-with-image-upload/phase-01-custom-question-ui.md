---
phase: 1
title: "Custom Question UI"
status: pending
priority: P2
dependencies: []
---

# Phase 1: Custom Question UI

## Overview

Add a `CustomQuestionSetup` component and wire it into `QuestionSelection` as a 4th tab. The component renders a task-type selector (Task 1 / Task 2), a prompt textarea, and a "Start Writing" CTA.

## Related Code Files

- Modify: `apps/web/src/app/components/question-selection.tsx`
- Create: `apps/web/src/app/components/custom-question-setup.tsx`

## Requirements

- Functional:
  - 4th tab value `"custom"` added to the existing `TabsList` (currently 3 cols → 4 cols).
  - `CustomQuestionSetup` accepts `onStart: (question: WritingQuestion) => void`.
  - Task-type toggle: Task 1 / Task 2 (defaults to Task 2).
  - Essay-type `<Select>` that updates based on selected task:
    - Task 1 options: `bar chart`, `line graph`, `pie chart`, `table`, `map`, `process`, `mixed`
    - Task 2 options: `opinion`, `discussion`, `agree or disagree`, `advantages and disadvantages`, `causes, problems and solutions`, `two-part question`, `positive or negative development`
    - Defaults: Task 1 → `"bar chart"`, Task 2 → `"opinion"`; resets to default when task changes.
  - Prompt `<Textarea>` — required, min 20 chars, max 2000 chars (mirrors `essaySubmissionSchema.question`), shows remaining char count.
  - "Start Writing" button disabled when `prompt.trim().length < 20`.
  - On submit: construct `WritingQuestion`:
    ```ts
    {
      id: "custom",
      task: selectedTask,        // "task1" | "task2"
      type: selectedEssayType,   // user-selected
      title: "Custom question",
      prompt: promptText.trim(),
      imageUrl: imageDataUrl ?? undefined,  // Phase 2
    }
    ```
  - Call `onSelectQuestion(question)` (same callback, no new prop needed).
  - Form state resets when the user leaves and re-enters the custom tab (no sessionStorage persistence).
- Non-functional: component stays under 150 lines; image upload slot left as a placeholder `{/* Phase 2: image upload */}` comment.

## Implementation Steps

1. Update `QuestionSelectionTab` type in `question-selection.tsx`:
   ```ts
   export type QuestionSelectionTab = WritingTaskType | "full-test" | "custom";
   ```
2. Change `TabsList` from `grid-cols-3` to `grid-cols-4` and add the new trigger:
   ```tsx
   <TabsTrigger value="custom" ...>{t('customQuestion.tab')}</TabsTrigger>
   ```
3. Add `<TabsContent value="custom">` that renders `<CustomQuestionSetup onStart={onSelectQuestion} />`.
4. Create `apps/web/src/app/components/custom-question-setup.tsx`:
   - State: `task` (`"task1" | "task2"`), `prompt` (string), `imageDataUrl` (string | null — wired in Phase 2).
   - Render: task toggle buttons (or `<Select>`), `<Textarea>`, char counter, image slot comment, CTA button.
   - On CTA click: build `WritingQuestion` and call `onStart`.
5. Ensure the `useEffect` in `QuestionSelection` that resets on `defaultTab` change also handles `"custom"`.

## Success Criteria

- [ ] 4th "Custom" tab renders without layout overflow on mobile (375 px).
- [ ] "Start Writing" is disabled when prompt is empty.
- [ ] Selecting Task 1/2 inside the custom tab works independently.
- [ ] Clicking "Start Writing" calls `onSelectQuestion` with `id: "custom"`.
- [ ] `pnpm run typecheck` passes.

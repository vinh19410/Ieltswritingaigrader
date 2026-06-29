---
phase: 4
title: "Essay Submission Integration"
status: pending
priority: P2
dependencies: [1, 2, 3]
---

# Phase 4: Essay Submission Integration

## Overview

Verify the full flow end-to-end: custom question → submit screen → grading → results. Fix any rough edges surfaced by testing the actual flow.

## Related Code Files

- Read: `apps/web/src/app/components/EssaySubmission.tsx`
- Read: `apps/web/src/app/app-flow-store.ts`
- Possibly modify: `apps/web/src/app/components/EssaySubmission.tsx`

## Flow Verification Checklist

1. User selects "Custom" tab → picks task + essay type → enters prompt (≥20 chars) → optionally uploads image → clicks "Start Writing".
2. `onSelectQuestion` is called with `{ id: "custom", task, type: userSelectedType, title: "Custom question", prompt, imageUrl? }`.
3. App flow store receives `setSelectedQuestion(question)` and navigates to `/submit`.
4. `EssaySubmission` receives `selectedQuestion` with `id: "custom"`.
5. `canFetchSampleEssay` returns `false` for `id === "custom"` → sample-essay toggle is hidden (already guarded).
6. If `imageUrl` is set, it should display in the prompt area.
7. User writes essay → submits → grading result shows normally.
8. Submission history: custom submissions appear with label "Custom question" (the `title` field value). No `questionId` link needed — the submission history already renders `title` from the saved record.

## Implementation Steps

1. Trace through `EssaySubmission.tsx` to confirm `selectedQuestion.imageUrl` rendering:
   - Task 1 questions from the API may carry `imageUrl`. Find where they're displayed.
   - If an `<img src={selectedQuestion.imageUrl}>` already exists, no change needed.
   - If not, add one in the question display area:
     ```tsx
     {selectedQuestion?.imageUrl && (
       <img
         src={selectedQuestion.imageUrl}
         alt="Question reference"
         className="mt-2 max-h-64 w-full rounded-md object-contain"
       />
     )}
     ```
2. Confirm `toQuestionSummary` in `app-flow-store.ts` handles `id === "custom"` gracefully — it already falls back to `title: "Custom"` when `selectedQuestion` is null, but since we pass a real question it will use the question's `title: "Custom question"`. No change needed.
3. Confirm `essaySubmissionSchema` does NOT include `imageUrl` — it doesn't; only `content`, `question`, `task`, `type`, `questionId`. The payload is safe.
4. Run `pnpm run typecheck` and resolve any errors.

## Success Criteria

- [ ] Full flow: custom tab → submit → grading result completes without errors.
- [ ] Reference image (if uploaded) is visible on the submission screen.
- [ ] Sample-essay toggle is hidden for custom questions.
- [ ] Grading API payload does NOT contain image data.
- [ ] Submission history shows the custom submission with label "Custom question".
- [ ] `pnpm run typecheck` passes.
- [ ] No console errors or React warnings during the flow.

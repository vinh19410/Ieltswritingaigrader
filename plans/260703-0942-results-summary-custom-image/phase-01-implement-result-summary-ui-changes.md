---
phase: 1
title: "Implement Result Summary UI Changes"
status: completed
effort: ""
priority: P2
dependencies: []
---

# Phase 1: Implement Result Summary UI Changes

## Overview

Update the normal grading results UI and flow-store summary mapping so the result page matches the requested Vietnamese UX copy and preserves attached prompt images.

## Requirements

- Functional: remove the bottom **Sửa lại bài viết** button from normal `/results`.
- Functional: keep **Nộp bài khác** working as the only bottom action.
- Functional: include optional `imageUrl` in `QuestionSummary` and render it inside **Tóm tắt đề bài**.
- Functional: use selected custom question metadata for custom results even when the grading response has no `questionId`.
- Functional: display the essay-type badge with only the first character uppercase.
- Non-functional: no API contract change, no upload persistence change, no new dependency.

## Architecture

Keep data flow simple:

1. `CustomQuestionSetup` already writes `selectedQuestion.imageUrl` for custom Task 1 prompt images.
2. `app-flow-store.ts` should extend `QuestionSummary` with `imageUrl?: string`.
3. `toQuestionSummary()` should copy `selectedQuestion.imageUrl` when the selected question matches the graded response by `questionId`, or when `selectedQuestion.id === "custom"` for direct custom grading.
4. `QuestionSummarySection` should render `question.imageUrl` as a contained preview below or near prompt text.
5. Remove the revise-action prop chain instead of hiding with CSS: `/results` should not compute/pass `onReviseEssay`; `GradingResults` and `ResultActionsSection` should no longer expose the unused revise prop.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/app-flow-store.ts` — add `imageUrl` to summary and preserve selected custom/published image metadata.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-feedback-sections.tsx` — render optional image and format essay-type label.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx` — remove revise prop forwarding.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_app/results.tsx` — remove revise callback and prop usage.
- Create: none.
- Delete: none.

## Implementation Steps

1. In `app-flow-store.ts`, update `QuestionSummary`:
   ```ts
   export type QuestionSummary = {
     task: WritingQuestion["task"];
     type: string;
     title: string;
     prompt: string;
     imageUrl?: string;
   };
   ```
2. Update `toQuestionSummary()` to prefer selected-question metadata when:
   - `result.essay.questionId === selectedQuestion.id`, or
   - `selectedQuestion.id === "custom"` for direct custom grading.
3. When selected metadata is used, return `imageUrl: selectedQuestion.imageUrl` only when it exists.
4. In `grading-results-feedback-sections.tsx`, add a small formatter:
   ```ts
   function formatEssayTypeLabel(type: string): string {
     return type ? `${type[0].toUpperCase()}${type.slice(1)}` : type;
   }
   ```
5. Use the formatter in the outline `Badge`.
6. Render `question.imageUrl` in `QuestionSummarySection` with `alt={question.title}`, `max-h`, `object-contain`, border, and responsive width. No modal/zoom unless later requested.
7. Remove `onReviseEssay` from `GradingResultsProps`, destructuring, and `ResultActionsSection`.
8. Remove `Pencil` import and revise button JSX from `ResultActionsSection`.
9. Remove `onReviseEssay` computation and prop from `/results`.
10. Keep `onNewEssay` unchanged.

## Success Criteria

- [x] No **Sửa lại bài viết** button rendered at the bottom of `/results`.
- [x] **Nộp bài khác** still renders and navigates back to `/questions`.
- [x] Custom Task 1 results with prompt image show that image in **Tóm tắt đề bài**.
- [x] Published Task 1 results with `imageUrl` show that image in **Tóm tắt đề bài**.
- [x] Custom results still show the custom prompt/type/title instead of generic fallback where selected metadata exists.
- [x] Type badge renders `Bar chart`, `Line graph`, `Opinion`, etc. with first character uppercase.

## Risk Assessment

- Risk: using stale `selectedQuestion` for summary. Mitigation: only prefer selected metadata on `questionId` match or explicit custom flow; existing `resetFlow()` clears state.
- Risk: large data URL images can stretch card. Mitigation: use bounded `max-h` and `object-contain`.
- Risk: removing revise prop may affect revision flow. Mitigation: current only requested removal is result-page bottom button; no other caller passes `onReviseEssay`.

## Security Considerations

No new data collection. Prompt image data URL remains existing client-side transient state. Do not persist raw uploads or image data beyond existing selected-question flow.

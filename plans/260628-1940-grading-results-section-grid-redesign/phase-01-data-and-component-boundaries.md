---
phase: 1
title: Data And Component Boundaries
status: completed
priority: P2
effort: 1.5h
dependencies: []
---

# Phase 1: Data And Component Boundaries

## Context Links

- Plan: `plans/260628-1940-grading-results-section-grid-redesign/plan.md`
- Existing result component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Existing annotation component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx`
- Results route: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_app/results.tsx`
- Store: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/app-flow-store.ts`

## Overview

Prepare the data shape and component boundaries before visual changes. `GradingResults` must receive the selected question summary and annotation model must expose stable ids shared by the annotated essay and inline error list.

## Key Insights

- `selectedQuestion` already has `title`, `type`, `task`, and `prompt`; no API change needed for published prompts.
- Custom submissions use `selectedQuestion=null`, but `GradingResponse.essay.question` is available before `app-flow-store.ts` strips `essay`. Capture a display-safe summary there.
- `essayContent` already exists through `revisionEssayContent`; `SubmissionDetailView` also passes essay content.
- Current annotation matching is private inside `essay-annotation-view.tsx`; click-scroll needs this model exported or shared.
- `GradingResults.tsx` is already over 200 lines, so redesign should split focused pieces instead of growing the file.

## Requirements

- Functional: `GradingResults` accepts optional question summary data.
- Functional: annotation spans and inline error items share stable ids.
- Functional: unmatched error examples are identifiable and can be displayed as non-scrollable items.
- Non-functional: no API/contract changes, no extra dependencies, preserve existing Popover behavior.

## Architecture

```text
results.tsx
  -> selectedQuestion ?? resultQuestionSummary
  -> <GradingResults question={questionSummary} essayContent=... />

app-flow-store.ts
  -> setGradingResult(result)
      -> resultQuestionSummary = selectedQuestion ?? summaryFrom(result.essay)
      -> gradingResult = omit(result, "essay")

essay-annotation-view.tsx
  -> createEssayAnnotationModel(content, errors)
      -> segments for essay rendering
      -> items for inline error list
      -> matched/unmatched flag per example

GradingResults.tsx
  -> computes annotation model once with useMemo
  -> passes model to AnnotatedEssaySection and InlineErrorsSection
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_app/results.tsx` - pass selected question into result UI.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/app-flow-store.ts` - store display-safe `resultQuestionSummary` before stripping `essay`.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx` - add props and compose smaller sections.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx` - export deterministic annotation model and accept active id.
- Optional create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-sections.tsx` - focused section components only if `GradingResults.tsx` remains too large.

## Implementation Steps

1. Add/export a shared display type near `GradingResult` in `app-flow-store.ts`:
   ```ts
   export type QuestionSummary = {
     task: WritingQuestion["task"];
     type: string;
     title: string;
     prompt: string;
   };
   ```

2. Add `resultQuestionSummary: QuestionSummary | null` to `AppFlowState`.

3. Derive summary in `setGradingResult` before `toDisplayGradingResult(result)` strips `essay`:
   ```ts
   function toQuestionSummary(result: GradingResponse, selectedQuestion: WritingQuestion | null): QuestionSummary {
     return selectedQuestion
       ? {
           task: selectedQuestion.task,
           type: selectedQuestion.type,
           title: selectedQuestion.title,
           prompt: selectedQuestion.prompt,
         }
       : {
           task: result.essay.task,
           type: result.essay.type,
           title: "Custom",
           prompt: result.essay.question,
         };
   }
   ```

4. Clear `resultQuestionSummary` in `setSelectedQuestion`, `clearGradingResult`, and `resetFlow`.

5. Extend `GradingResultsProps`:
   ```ts
   question?: QuestionSummary | null;
   ```

6. Update `results.tsx` to pass `selectedQuestion ?? resultQuestionSummary`:
   ```tsx
   <GradingResults
     result={gradingResult}
     question={selectedQuestion ?? resultQuestionSummary}
     essayContent={essayContent ?? undefined}
     ...
   />
   ```

7. Update `SubmissionDetailView` to pass a local question summary from `submission.essay`:
   ```tsx
   question={{
     task: submission.essay.task,
     type: submission.essay.type,
     title: "Saved submission",
     prompt: submission.essay.question,
   }}
   ```

8. Refactor annotation matching into a shared exported helper in `essay-annotation-view.tsx`:
   ```ts
   export type EssayAnnotationItem = {
     id: string;
     category: string;
     text: string;
     correction: string;
     explanation: string;
     matched: boolean;
   };
   ```

9. Generate ids from stable indexes plus a component prefix, not text content:
   ```ts
   const id = `${idPrefix}-annotation-${categoryIndex}-${exampleIndex}`;
   ```

10. Ensure the same helper creates:
   - `segments` for rendering the essay.
   - `items` for rendering the inline error list.
   - `unmatched` info for examples not found in normalized essay text.

11. Keep `getUnmatchedErrors` working or replace its call sites with the new model. Do not break `SubmissionDetailView`.

12. Decide file split after implementation starts:
   - If `GradingResults.tsx` stays above 200 lines after adding sections, extract section components to `grading-results-sections.tsx`.
   - Do not create `GradingResultsEnhanced.tsx` or parallel replacement files.

## Todo List

- [ ] Add `question` prop to result route/component boundary.
- [ ] Store `resultQuestionSummary` from the grading response for custom submissions.
- [ ] Export shared annotation model with stable ids.
- [ ] Prefix annotation DOM ids per `GradingResults` instance.
- [ ] Add active annotation id support to essay rendering.
- [ ] Preserve existing correction Popover layout.
- [ ] Keep unmatched error detection compatible.

## Success Criteria

- [ ] `selectedQuestion` appears in `GradingResults` props without API changes.
- [ ] `/submit/custom` results can still show a question summary.
- [ ] Annotation model can tell matched vs unmatched examples.
- [ ] Rendered annotation spans have DOM ids matching right-side list items.
- [ ] Existing `SubmissionDetailView` still typechecks.
- [ ] No new runtime dependency added.

## Risk Assessment

- Risk: annotation ids drift between essay and error list if computed twice. Mitigation: one exported helper; deterministic indexes.
- Risk: duplicate annotation ids if multiple result components render together. Mitigation: prefix ids with a `useId`-derived component id.
- Risk: custom submissions lose the question because `essay` is stripped. Mitigation: capture `resultQuestionSummary` inside `setGradingResult`.
- Risk: normalized text loses paragraph layout. Existing accepted behavior; do not change in this phase.
- Risk: refactor breaks existing `getUnmatchedErrors`. Mitigation: keep wrapper or update all call sites in same phase.

## Security Considerations

- No new user input execution.
- Continue rendering text as React text nodes, not `dangerouslySetInnerHTML`.
- Do not persist essay text beyond current existing flow-store behavior.

## Next Steps

- Phase 2 uses the shared model to build the section grid and click-scroll interaction.

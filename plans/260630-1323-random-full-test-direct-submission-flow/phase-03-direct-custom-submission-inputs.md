---
phase: 3
title: "Direct custom submission inputs"
status: completed
priority: P1
dependencies: [1]
---

# Phase 3: Direct custom submission inputs

## Overview

Replace current custom-question preselection with a direct checker form where the user enters prompt, optional Task 1 image, and essay answer, then submits for grading.

## Requirements

- Functional: user selects Task 1 or Task 2 and essay/question type.
- Functional: user enters prompt text.
- Functional: Task 1 allows prompt image upload/paste/preview; Task 2 hides or disables prompt image.
- Functional: user can type essay content and submit directly without navigating through a separate question setup step.
- Functional: UI prepares for handwritten image and document uploads, but only enables them when real extraction exists.
- Non-functional: keep essay draft in component state; do not persist essay text in Zustand.

## Architecture

Turn `CustomQuestionSetup` into the direct submission surface or replace its internals while keeping the same route/tab integration. It can reuse existing `StructuredEssayForm` sections from `EssaySubmission` for typed essay input, but submit directly through the same grading mutation used by `/submit`.

Recommended MVP for this phase:

- Prompt source: textarea + optional Task 1 image preview.
- Essay source: typed textarea/structured essay sections.
- Disabled upload source selectors for handwritten image and docs with copy "coming after extraction support" unless Phase 4 is implemented in same pass.
- Submit uses existing `EssaySubmissionPayload` shape for typed text.

Direct form payload:

```ts
{
  task,
  type,
  question: prompt.trim(),
  content: typedEssayText,
}
```

No `questionId` for direct submissions.

## Related Code Files

- Modify: `apps/web/src/app/components/custom-question-setup.tsx`
- Modify: `apps/web/src/app/components/question-selection.tsx`
- Modify: `apps/web/src/routes/questions.tsx`
- Modify: `apps/web/src/routes/submit.tsx` if `/submit/custom` becomes unnecessary or redirects back to tab.
- Modify: `apps/web/src/app/app-flow-store.ts` only if current selected custom question flow can be removed.
- Reuse: `apps/web/src/app/components/essay-submission/structured-essay-form.tsx`
- Reuse: `apps/web/src/app/components/ui/*`

## Implementation Steps

1. Locate how custom tab `onStart` currently navigates to `/submit/custom`.
2. Change the custom tab handler to call the grading mutation directly or render a local direct submission component with `onSubmit` wired to existing grading mutation.
3. Add task/type controls and reset essay type when task changes.
4. Keep existing prompt image validation/paste logic but gate it to Task 1 only.
5. Add typed essay input using existing structured essay sections or a single textarea if simpler.
6. Add source selector UI for `Text`, `Handwritten image`, and `Document`; enable only `Text` until Phase 4 extraction is ready.
7. On successful grading, store display-safe result and navigate to `/results` same as current submit flow.
8. Remove or redirect `/submit/custom` only after all callers are updated.

## Success Criteria

- [x] Custom tab behaves as direct IELTS writing score checker.
- [x] User does not need to click through a separate custom question page before entering essay.
- [x] Task 1 image attach is visible and validated; Task 2 image attach is hidden or unavailable.
- [x] Typed direct submission grades through current API path.
- [x] Unsupported upload modes are not presented as working.

## Risk Assessment

- Risk: duplicating grading mutation logic between routes. Mitigation: extract a small local helper/hook only if duplication becomes real.
- Risk: huge component growth. Mitigation: if `custom-question-setup.tsx` exceeds maintainable size, split direct form subcomponents with kebab-case names.

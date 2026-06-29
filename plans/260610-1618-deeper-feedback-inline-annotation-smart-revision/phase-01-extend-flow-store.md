---
phase: 1
title: "Extend Flow Store"
status: complete
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Extend Flow Store

## Overview

Add two new fields to `app-flow-store.ts`: `revisionEssayContent` (the essay text to pre-fill on revision) and `previousGradingResult` (the result before the latest revision). Also update `setGradingResult` to keep the current content + promote old result.

## Requirements

- Functional: store essay content alongside grading result so results page can render annotations; store previous result so delta card can compare.
- Non-functional: no browser persistence — memory-only. Keep store minimal (YAGNI).

## Related Code Files

- Modify: `apps/web/src/app/app-flow-store.ts`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (call store action before `onSubmit`)
- Modify: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` (pass `isRevision` flag)

## Implementation Steps

1. Open `apps/web/src/app/app-flow-store.ts`.

2. Add three new state fields:
```ts
revisionEssayContent: string | null        // flat joined string for annotation display
revisionEssaySections: EssaySection[] | null  // structured sections for form pre-fill
previousGradingResult: GradingResult | null   // result before latest revision
```
Import `EssaySection` from `./components/essay-submission/structured-essay-form`.

3. Add `setRevisionContent` action that stores both the flat string and sections atomically:
```ts
setRevisionContent: (content: string, sections: EssaySection[]) =>
  set({ revisionEssayContent: content, revisionEssaySections: sections })
```

4. Update `setGradingResult` to accept an `isRevision` flag — only promote when explicitly revising:
```ts
setGradingResult: (result: GradingResponse, isRevision = false) =>
  set((state) => ({
    previousGradingResult: isRevision ? state.gradingResult : null,
    gradingResult: toDisplayGradingResult(result),
    gradingPolling: false,
    gradingJobId: null,
  }))
```

5. Update `setSelectedQuestion` to also clear revision state (prevents stale delta card on unrelated essays):
```ts
setSelectedQuestion: (question) => set({
  selectedQuestion: question,
  gradingResult: null,
  previousGradingResult: null,
  revisionEssayContent: null,
  revisionEssaySections: null,
})
```

6. Update `resetFlow` to clear all revision state:
```ts
resetFlow: () => set({
  selectedQuestion: null, gradingResult: null, quotaInfo: null,
  gradingJobId: null, gradingPolling: false,
  revisionEssayContent: null, revisionEssaySections: null, previousGradingResult: null,
})
```

7. In `apps/web/src/app/components/EssaySubmission.tsx`, call `setRevisionContent` inside `handleSubmit` BEFORE calling `onSubmit` — this captures content for both sync and async (queued) grading paths before the component unmounts:
```ts
// At top of component, read store action
const setRevisionContent = useAppFlowStore(s => s.setRevisionContent)

// In handleSubmit, before onSubmit:
setRevisionContent(fullContent, sections)
onSubmit({ task: taskType, type: essayType, content: fullContent, question })
```

8. In `apps/web/src/routes/_fullscreen/submit.$questionId.tsx`, add `validateSearch` to read the `revise` search param and pass `isRevision` to `setGradingResult`:
```ts
// Existing route already has validateSearch shape — add revise flag:
validateSearch: (search) => ({ revise: search.revise === 'true' })

// In useGradingMutation, expose isRevision to onSuccess:
// Pass it via mutation context or read from search param hook
```
Full integration is detailed in Phase 4.

9. Audit all existing `setGradingResult` call sites (2 known):
   - `submit.$questionId.tsx:67` — `setGradingResult(result.data)` (sync path → pass `isRevision` from search param)
   - `results.tsx:63` — `setGradingResult(result.result)` (polling path → also pass `isRevision` from sessionStorage or store flag)

## Success Criteria

- [x] `revisionEssayContent` and `revisionEssaySections` are both set on every essay submission (before API call)
- [x] `previousGradingResult` is non-null only after an explicit revision resubmission
- [x] `setSelectedQuestion` clears `previousGradingResult` and revision fields
- [x] `resetFlow` clears all new fields
- [x] Both `setGradingResult` call sites updated with `isRevision` param
- [x] TypeScript compiles with no errors (`pnpm run typecheck`)

## Risk Assessment

Medium — `setGradingResult` signature change affects 2 call sites (both must be updated). `EssaySection` import in store creates a cross-package dependency — verify the import path resolves correctly from `app-flow-store.ts`.

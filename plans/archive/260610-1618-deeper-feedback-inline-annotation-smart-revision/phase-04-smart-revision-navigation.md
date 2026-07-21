---
phase: 4
title: "Smart Revision Navigation"
status: complete
priority: P1
effort: "2h"
dependencies: [1]
---

# Phase 4: Smart Revision Navigation

## Overview

Add a "Revise Essay" button to the results page that navigates to `/_fullscreen/submit/$questionId?revise=true`. The submit route reads the flag, pre-fills sections from `revisionEssaySections` in the store, and passes `isRevision=true` to `setGradingResult` so the delta card appears after resubmission.

> **Critical architectural correction (from red team):** The plan originally targeted `apps/web/src/routes/_app/submit.tsx` — that file does not exist. The real file is `apps/web/src/routes/_fullscreen/submit.$questionId.tsx`. Navigation requires a `questionId` — use `selectedQuestion.id` from the store (preserved because `setSelectedQuestion` isn't called on revision).

## Requirements

- Functional: "Revise Essay" button visible on results page; navigates to `/submit/:questionId?revise=true`; sections pre-filled from store; question prompt preserved; user can edit and resubmit.
- Non-functional: back-button works correctly (TanStack Router history); no modal.

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx` (add Revise button + `onReviseEssay` prop)
- Modify: `apps/web/src/routes/_app/results.tsx` (wire `onReviseEssay` + read store fields)
- Modify: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` (add `validateSearch`, read revise flag, pre-fill sections)
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (accept `initialSections?: EssaySection[]` prop)

## Implementation Steps

1. In `GradingResults.tsx`, add `onReviseEssay: () => void` to `GradingResultsProps` and update button row:
```tsx
<div className="flex gap-3">
  <Button onClick={onReviseEssay} variant="outline" className="flex-1">
    <Pencil className="w-4 h-4 mr-2" />
    {t('grading.reviseEssay')}
  </Button>
  <Button onClick={onNewEssay} variant="default" className="flex-1">
    {t('grading.newEssay')}
  </Button>
</div>
```

2. In `results.tsx`, read `selectedQuestion` from store and wire `onReviseEssay`. Hide Revise button when `selectedQuestion` is null (custom submissions):
```ts
const selectedQuestion = useAppFlowStore(s => s.selectedQuestion)

const onReviseEssay = () => {
  if (!selectedQuestion) return
  void navigate({
    to: '/submit/$questionId',
    params: { questionId: selectedQuestion.id },
    search: { revise: 'true' },
  })
}
```

3. In `apps/web/src/routes/_fullscreen/submit.$questionId.tsx`, add `validateSearch` to existing route:
```ts
export const Route = createFileRoute("/_fullscreen/submit/$questionId")({
  validateSearch: (search: Record<string, unknown>) => ({
    revise: search.revise === 'true',
  }),
  component: SubmitRoute,
  // ...existing pendingComponent, errorComponent
})
```

4. Update `useGradingMutation` to accept `isRevision: boolean` and pass it to `setGradingResult`:
```ts
function useGradingMutation(isRevision: boolean) {
  // ...
  onSuccess: (result) => {
    if ('queued' in result) {
      sessionStorage.setItem('gradingIsRevision', String(isRevision))
      startPolling(result.jobId)
      void navigate({ to: '/results' })
      return
    }
    setGradingResult(result.data, isRevision)
    setQuotaInfo(result.quota)
    // ...
  }
}
```

5. In `PollingView` inside `results.tsx`, read `isRevision` from sessionStorage when calling `setGradingResult`:
```ts
if (result.status === 'completed') {
  const isRevision = sessionStorage.getItem('gradingIsRevision') === 'true'
  sessionStorage.removeItem('gradingIsRevision')
  setGradingResult(result.result, isRevision)
  // ...
}
```

6. In `EssaySubmission.tsx`, add `initialSections?: EssaySection[]` prop. Apply on mount via `useEffect`:
```ts
interface EssaySubmissionProps {
  onSubmit: (essay: EssaySubmissionPayload) => void
  selectedQuestion: WritingQuestion | null
  isGrading?: boolean
  initialSections?: EssaySection[]
}

// In component body:
useEffect(() => {
  if (initialSections && initialSections.length > 0) {
    setSections(initialSections)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [])
```

7. In `QuestionSubmitView`, read `revisionEssaySections` from store and pass as `initialSections` when `revise=true`:
```ts
function QuestionSubmitView({ questionId }: { questionId: string }) {
  const { revise } = Route.useSearch()
  const revisionSections = useAppFlowStore(s => s.revisionEssaySections)
  // ...
  return (
    <EssaySubmission
      selectedQuestion={selectedQuestion}
      isGrading={isPending}
      onSubmit={(essay) => submit(essay, revise)}
      initialSections={revise ? (revisionSections ?? undefined) : undefined}
    />
  )
}
```

8. Add "Revising" banner to `EssaySubmission.tsx` above the form when `initialSections` is truthy:
```tsx
{initialSections && initialSections.length > 0 && (
  <div className="px-4 py-2 text-sm bg-primary/10 text-primary border-b">
    {t('revisingBanner')}
  </div>
)}
```

9. Add i18n keys:
- `apps/web/src/i18n/locales/en/common.json` + `vi/common.json`: `grading.reviseEssay`
  - EN: `"Revise Essay"` / VI: `"Sửa lại bài viết"`
- `apps/web/src/i18n/locales/en/submission.json` + `vi/submission.json`: `revisingBanner`
  - EN: `"Revising your essay — edit sections and resubmit to see your new score"`
  - VI: `"Bạn đang sửa bài — chỉnh sửa và nộp lại để xem điểm mới"`

10. Run typecheck.

## Success Criteria

- [x] "Revise Essay" button visible on results page (hidden when `selectedQuestion` is null)
- [x] Clicking navigates to `/_fullscreen/submit/$questionId?revise=true`
- [x] All 4 essay sections pre-filled with original content
- [x] "Revising" banner shown when `?revise=true`
- [x] Question prompt still shown correctly (from `selectedQuestion` in store)
- [x] `setGradingResult` called with `isRevision=true` on revision resubmission
- [x] Polling path (`PollingView`) also passes `isRevision` via sessionStorage
- [x] `previousGradingResult` non-null after revision resubmission
- [x] i18n keys added to correct namespaces
- [x] TypeScript compiles clean

## Risk Assessment

Medium — `useGradingMutation` signature changes; both `CustomSubmitView` and `QuestionSubmitView` call it and must be updated. The `custom` questionId path doesn't have a stored `selectedQuestion` — Revise button must be hidden in that case.

---
phase: 3
title: "Integrate Annotations into Results"
status: complete
priority: P1
effort: "1h"
dependencies: [1, 2]
---

# Phase 3: Integrate Annotations into Results

## Overview

Add `EssayAnnotationView` into `GradingResults.tsx` as a new collapsible section below the score overview, showing the annotated essay. Wire `essayContent` from the flow store through `results.tsx` → `GradingResults`.

## Requirements

- Functional: annotated essay visible in results page; only shown when `essayContent` is non-null and `errors` array is non-empty.
- Non-functional: collapsible (user can hide if not needed); doesn't break existing criteria tabs or error table.

> **Phase dependency:** `essayContent` and `previousResult` come exclusively from the new Zustand fields added in Phase 1. If Phase 1 is incomplete, these props will be `undefined` at runtime with no TypeScript error (they are optional). Make `essayContent` a non-optional `string` and have `results.tsx` pass `revisionEssayContent ?? ''` to surface this at compile time.

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/routes/_app/results.tsx`

## Implementation Steps

1. Update `GradingResultsProps` to accept optional `essayContent`:
```ts
interface GradingResultsProps {
  result: GradingResult
  onNewEssay: () => void
  essayContent?: string      // ← add
  previousResult?: GradingResult | null  // ← for Phase 5
}
```

2. In `GradingResults.tsx`, add a collapsible "Annotated Essay" section using shadcn `Collapsible` (already available via Radix) between the score overview card and the criteria tabs. Default to open:
```tsx
{essayContent && result.errors.length > 0 && (
  <Collapsible defaultOpen>
    <CollapsibleTrigger asChild>
      <Button variant="ghost" size="sm" className="w-full justify-between">
        {t('grading.annotatedEssay')}
        <ChevronsUpDown className="h-4 w-4" />
      </Button>
    </CollapsibleTrigger>
    <CollapsibleContent>
      <Card>
        <CardContent className="pt-4">
          <EssayAnnotationView content={essayContent} errors={result.errors} />
        </CardContent>
      </Card>
    </CollapsibleContent>
  </Collapsible>
)}
```

3. In `apps/web/src/routes/_app/results.tsx`, read `revisionEssayContent` and `previousGradingResult` from the flow store:
```ts
const essayContent = useAppFlowStore(s => s.revisionEssayContent)
const previousResult = useAppFlowStore(s => s.previousGradingResult)
```
Pass both to `<GradingResults>`.

4. Add i18n key `grading.annotatedEssay` to both `en/submission.json` and `vi/submission.json`:
- EN: `"annotatedEssay": "Annotated Essay"`
- VI: `"annotatedEssay": "Bài viết có chú thích"`

5. Run typecheck.

## Success Criteria

- [x] Annotated essay section visible in results when errors exist
- [x] Section is collapsible (open by default)
- [x] Hidden when `essayContent` is null or errors array is empty
- [x] i18n keys added for both languages
- [x] TypeScript compiles clean

## Risk Assessment

Low — additive UI change. Existing criteria tabs and error card unaffected.

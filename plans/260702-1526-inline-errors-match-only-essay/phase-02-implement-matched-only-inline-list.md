---
phase: 2
title: "Implement Matched-Only Inline List"
status: completed
priority: P1
dependencies: [1]
effort: "small"
---

# Phase 2: Implement Matched-Only Inline List

## Overview

Update result rendering so inline error cards are built only from matched annotation items. Remove the fallback that creates synthetic unmatched inline items from raw `result.errors`.

## Requirements

- Functional: `InlineErrorsSection` receives only matched items.
- Functional: `scrollToAnnotation` continues to target rendered annotation IDs.
- Functional: The annotated essay section still receives full `result.errors` and model data.
- Non-functional: Keep the component readable; avoid new abstraction unless the filtering logic repeats.
- Non-functional: Preserve current styling for matched cards.

## Architecture

Use the existing `EssayAnnotationModel` as the source of truth:

```tsx
const inlineErrorItems = annotationModel?.items.filter((item) => item.matched) ?? [];
```

Then render:

```tsx
<InlineErrorsSection items={inlineErrorItems} onSelect={scrollToAnnotation} />
```

Because `InlineErrorsSection` already returns `null` for empty arrays, this hides the panel when there are no matched errors.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Modify if direct unmatched UI becomes dead code: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-inline-errors-section.tsx`
- Do not modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`
- Do not modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts`

## Implementation Steps

1. In `GradingResults`, replace the fallback `result.errors.flatMap(...)` unmatched item construction with `annotationModel?.items.filter((item) => item.matched) ?? []`.
2. Remove the now-unused `EssayAnnotationItem` import if TypeScript inference no longer needs it.
3. Check if `InlineErrorItem` unmatched branch is now unreachable from the production caller.
4. Keep `InlineErrorsSection` unmatched rendering as a defensive branch for now; do not remove `XCircle`, `grading.notFoundInEssay`, or disabled unmatched styling in this fix.
5. Only tighten `InlineErrorsSection` itself if implementation discovers a direct caller that can bypass `GradingResults`, or if a tiny test-backed cleanup stays clearly smaller than keeping the defensive branch.

## Success Criteria

- [x] No synthetic unmatched inline items are created in `GradingResults`.
- [x] Inline Errors panel hides when `essayContent` is absent.
- [x] Inline Errors panel hides when every example fails matching.
- [x] Matched examples still render clickable cards.
- [x] The phrase `Không tìm thấy trong bài` is not reachable from grading results UI through the production `GradingResults` caller.

## Risk Assessment

- Risk: Keeping defensive unmatched rendering leaves dead UI text in code.
- Mitigation: Behavior is controlled at caller. Keep dead-looking branch to avoid a broader refactor unless a direct caller or tiny test-backed cleanup justifies removal.
- Risk: Removing fallback may make legacy saved results look like they have fewer inline errors.
- Mitigation: Inline means located in essay. Unlocated examples should stay out.

## Unresolved Questions

<!-- Updated: Validation Session 1 - recommended cleanup answer applied -->

None.

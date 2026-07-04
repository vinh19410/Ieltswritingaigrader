---
phase: 3
title: "Criterion Navigator UI"
status: completed
priority: P1
dependencies: [1, 2]
effort: "4h"
---

# Phase 3: Criterion Navigator UI

## Overview

Replace the current inline error list panel with a criterion-first navigator that groups matched inline errors by IELTS criterion and applies matching colors in the list and annotated essay. This phase keeps the existing results grid and matched-only contract.

<!-- Updated: Validation Session 1 - render a neutral Uncategorized bucket only when matched legacy missing-criterion items exist -->

## Requirements

- Functional: current inline error panel position renders four criterion controls with count and color.
- Functional: selecting a criterion filters/expands matched inline errors below that criterion.
- Functional: each error row displays original text, correction, explanation, source category, and visible criterion label.
- Functional: click-scroll still targets the exact annotation id and applies same criterion color.
- Functional: if no matched errors exist, keep the prior matched-only behavior and hide the inline panel; when the panel renders, show all four criteria and disable zero-count criteria.
- Functional: legacy examples without criterion render as a neutral `Uncategorized` bucket only if they can still be matched; do not fold them into a real IELTS criterion.
- Non-functional: color is never the only signal; labels and badges remain visible.
- Non-functional: no new UI library.

## Architecture

```text
EssayAnnotationItem
  + criterion?: InlineErrorCriterion

criterion-style-map.ts
  criterion label + color classes + badge classes

getMatchedInlineErrorItems(model)
  -> matched items only
  -> helper groups/counts by criterion

CriterionInlineErrorsSection
  -> four criterion controls
  -> optional Uncategorized bucket when legacy matched items lack criterion
  -> selected criterion's matched errors
  -> onSelect(item)

EssayAnnotationView
  -> annotation segment carries criterion
  -> span class from criterion style map
  -> active highlight uses same criterion family
```

Create one helper file for criterion metadata to avoid scattered Tailwind strings:

`apps/web/src/app/components/grading-inline-error-criterion-styles.ts`

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-inline-errors-section.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-inline-error-items.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Create: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-inline-error-criterion-styles.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/en/common.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/i18n/locales/vi/common.json`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/grading-results-inline-error-items.test.ts`

## Implementation Steps

1. Tests Before:
   - Extend `grading-results-inline-error-items.test.ts` to include items with criteria.
   - Add helper tests for grouping/counting matched items by criterion, including zero-count criteria and a legacy missing-criterion item.
   - Add a test proving unmatched items are still filtered before grouping.
2. Add `grading-inline-error-criterion-styles.ts`:
   - Export canonical criterion order.
   - Export label key mapping.
   - Export safe style tokens for button, badge, text highlight, and active highlight.
   - Include a neutral legacy fallback style.
3. Update `EssayAnnotationItem` and annotation segments:
   - Carry `criterion` from `example.criterion`.
   - Preserve category/categoryIndex/exampleIndex/id.
   - Ensure positioned annotation segments carry criterion for span styling.
4. Update `EssayAnnotationView`:
   - Replace hard-coded red highlight with criterion style classes.
   - Active annotation class uses the same criterion color family instead of generic yellow.
   - Keep Popover content unchanged unless adding a visible criterion badge is lightweight.
5. Replace current grouping in `InlineErrorsSection`:
   - Group by criterion in canonical order, not by free-form category.
   - Render four criterion controls/cards in the panel header/body.
   - Render a neutral `Uncategorized` bucket only when matched legacy items without criterion exist.
   - Render selected criterion errors below controls.
   - Show category as secondary metadata inside each row.
   - Keep buttons keyboard focusable with `aria-controls`.
6. Update i18n:
   - Add labels for criterion navigator title, empty criterion state, and legacy uncategorized fallback.
   - Reuse existing criterion labels where practical from `submission` namespace, but avoid awkward cross-namespace coupling if it complicates tests.
7. Update `GradingResults.tsx` only as needed:
   - Keep grid placement: annotated essay left, criterion navigator right.
   - Keep `getMatchedInlineErrorItems(annotationModel)` as the only data source.
8. Tests After:
   - Run focused helper tests.
   - Run web typecheck.
9. Regression Gate:
   - `node --import tsx --test apps/web/test/grading-results-inline-error-items.test.ts`
   - `pnpm --filter @writebuddy/web typecheck`

## Success Criteria

- [ ] UI no longer groups inline errors primarily by free-form category.
- [ ] Four criterion controls render in canonical order with count and label, plus a neutral `Uncategorized` bucket only when needed.
- [ ] Matched errors show under the selected criterion and remain clickable.
- [ ] Essay highlights use criterion-specific colors.
- [ ] Active click highlight uses the same criterion color family.
- [ ] Legacy matched examples without criterion do not crash.
- [ ] Unmatched examples remain hidden from the panel.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Tailwind dynamic classes get purged | Colors missing in production | Use static class strings in a typed map. |
| Panel becomes crowded on mobile | Poor UX | Use compact segmented controls and stacked error list. |
| Color contrast fails | Accessibility issue | Pair colors with labels; choose light/dark classes with readable text. |
| Existing click-scroll regresses | Core interaction broken | Keep item id source unchanged and test id preservation. |

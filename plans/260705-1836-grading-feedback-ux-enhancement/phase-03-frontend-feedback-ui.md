---
phase: 3
title: "Frontend Feedback UI"
status: pending
priority: P1
dependencies: [2]
---

# Phase 3: Frontend Feedback UI

## Overview

Update the grading result UI to:
1. Merge inline errors into each criterion tab (remove separate `InlineErrorsSection` card).
2. Render enriched `strengths` items — exact quote + upgrade hint.
3. Render enriched `suggestions` items — problem phrase + fix + explanation.
4. Render topic collocations label update ("Topic vocabulary" instead of "Collocations nên học").
5. Keep `AnnotatedEssaySection` (with highlight scroll) — just move the error list inside the tab.

## Requirements

### Layout change in `GradingResults.tsx`

Remove `<InlineErrorsSection>` from the top-level grid. Instead, pass the `annotationModel` and `inlineErrorItems` down to `CriteriaTabsSection` so each tab can render its own errors.

Current grid:
```
QuestionSummarySection | OverallBandSection
AnnotatedEssaySection  | InlineErrorsSection   ← remove this
CriteriaTabsSection (xl:col-span-2)
GradingFullEssayRewriteSection (xl:col-span-2)
```

New grid:
```
QuestionSummarySection | OverallBandSection
AnnotatedEssaySection  | (empty or ScoreDeltaCard moved here)
CriteriaTabsSection (xl:col-span-2)  ← errors live inside each tab
GradingFullEssayRewriteSection (xl:col-span-2)
```

### `CriteriaTabsSection` changes

Add props:
```ts
interface CriteriaTabsSectionProps {
  result: GradingResult
  inlineErrorItems: EssayAnnotationItem[]
  annotationModel: EssayAnnotationModel | null
  onSelectError: (item: EssayAnnotationItem) => void
}
```

Inside each `TabsContent`, after `ScoreDetail`, render `<CriteriaInlineErrors>` filtered to that criterion.

### `ScoreDetail` — Strengths rendering

For each strength item (`StrengthItem`):
```
✓  [text — Vietnamese with quoted phrase]
   ↑  [upgradeHint]   ← only shown when canUpgradeFurther === true, styled in blue/muted
```

Use a `<Collapsible>` or just conditional render for `upgradeHint` — keep it subtle, not cluttered.

### `ScoreDetail` — Suggestions rendering

For each suggestion (`SuggestionItem`):
```
→  [explanation — Vietnamese]
   Original:  "[problem]"
   Improved:  "[fix]"
```

Style `problem` in muted/strikethrough, `fix` in green/italic to clearly show before/after.

### `GradingFullEssayRewriteSection` — label update

Change "Collocations nên học" → "Từ vựng theo chủ đề" (topic vocabulary).

The component already receives `collocations` prop — just update the label string. Also update the prop name from `improvedEssayCollocations` → `topicCollocations` to match the contract rename.

### New component: `CriteriaInlineErrors`

Extract the per-criterion error rendering from what `InlineErrorsSection` does today, filtered by `criterion === tabCriterionKey`. Render inline inside the tab, not as a separate card.

```tsx
function CriteriaInlineErrors({
  criterion,
  items,
  onSelect,
}: {
  criterion: InlineErrorCriterion
  items: EssayAnnotationItem[]
  onSelect: (item: EssayAnnotationItem) => void
})
```

Keep the click-to-scroll behaviour — call `onSelect` which triggers the scroll in `GradingResults`.

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/app/components/grading-results-score-sections.tsx`
- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Create: `apps/web/src/app/components/grading-criteria-inline-errors.tsx`
- Delete or keep as fallback: `apps/web/src/app/components/grading-results-inline-errors-section.tsx` (can keep for now, just stop rendering it at top level)

## Implementation Steps

1. Create `grading-criteria-inline-errors.tsx` — accepts `criterion`, filtered `items[]`, `onSelect`. Renders a compact list of error examples matching that criterion. Style matches the existing `InlineErrorsSection` error pill style.
2. Update `CriteriaTabsSection` — add `inlineErrorItems`, `annotationModel`, `onSelectError` props. Pass filtered items to `CriteriaInlineErrors` inside each tab.
3. Update `GradingResults.tsx` — remove `<InlineErrorsSection>` from top-level grid. Pass `inlineErrorItems`, `annotationModel`, `scrollToAnnotation` into `CriteriaTabsSection`.
4. Update `ScoreDetail` — render `StrengthItem` objects with upgrade hint instead of plain strings.
5. Update `ScoreDetail` — render `SuggestionItem` objects with problem/fix/explanation layout.
6. Update `grading-full-essay-rewrite-section.tsx` — rename `improvedEssayCollocations` prop to `topicCollocations`, update label string to "Từ vựng theo chủ đề".
7. Run `pnpm typecheck` — fix type errors.
8. Start dev server (`pnpm run dev`) and manually test with a real grading result: verify each criterion tab shows its errors, strengths show upgrade hints, suggestions show before/after phrases, rewrite section shows updated label.

## Success Criteria

- [ ] No standalone `InlineErrorsSection` rendered above the criteria tabs
- [ ] Each criterion tab shows inline errors for that criterion only
- [ ] Strengths show `upgradeHint` when `canUpgradeFurther` is true
- [ ] Suggestions show `problem` (original phrase) + `fix` (improved phrase) + `explanation`
- [ ] Rewrite section header reads "Từ vựng theo chủ đề" for the collocation list
- [ ] Click-to-scroll on error items still works inside criterion tabs
- [ ] `pnpm typecheck` passes with zero errors
- [ ] No visual regressions in OverallBandSection, AnnotatedEssaySection, or ScoreDeltaCard

## Risk Assessment

- **[VALIDATED]** Add an error count badge on each tab trigger label (e.g. "Task Response (3)") so students know errors exist before clicking. Only show the badge when count > 0. This preserves discoverability without keeping the old standalone card.
- `StrengthItem` / `SuggestionItem` are new object shapes. If backward-compat mode (Phase 2 optional fields) is in place, `ScoreDetail` must handle both old string format and new object format during transition. Use a type guard: `typeof item === 'string'` → render plain string; `typeof item === 'object'` → render new layout.

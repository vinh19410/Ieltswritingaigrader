---
phase: 4
title: "Criterion Tab Navigation"
status: completed
priority: P2
dependencies: [2]
effort: "medium"
---

# Phase 4: Criterion Tab Navigation

## Context Links

- Result container: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Criteria tabs: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-score-sections.tsx`
- Essay annotation view: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx`
- Criterion styles: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-inline-error-criterion-styles.ts`
- Inline error item tests: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/grading-results-inline-error-items.test.ts`

## Overview

Make the four criterion tabs visually self-identifying in inactive and active states, then wire essay highlight clicks to open the matching criterion tab.

## Requirements

- Functional: inactive tabs keep a light criterion color.
- Functional: active tab uses stronger color plus visible border.
- Functional: clicking highlighted essay error selects the tab for that error's criterion.
- Functional: click keeps the existing popover behavior and active highlight flash.
- Functional: legacy/uncategorized errors do not crash and keep current tab.
- Non-functional: reuse existing Radix Tabs and `CRITERION_STYLES`; avoid duplicating color constants.

## Architecture

State lives in `GradingResults`:

```text
activeCriterionTab state
  -> CriteriaTabsSection value/onValueChange
  -> EssayAnnotationView onAnnotationSelect(id, criterion)
  -> setActiveCriterionTab(mapCriterionToTabValue(criterion))
```

Use a single map between criterion keys and tab values:

```text
taskResponse -> taskResponse
coherenceCohesion -> coherence
lexicalResource -> lexical
grammaticalRange -> grammar
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-inline-error-criterion-styles.ts` — add tab trigger classes or structured inactive/active style fields.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-score-sections.tsx` — controlled tabs and tab style usage.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx` — optional click callback from annotation span.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-feedback-sections.tsx` — pass annotation click callback through `AnnotatedEssaySection`.
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx` — own active tab state and annotation callback.
- Create or modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/test/grading-results-criterion-tab-navigation.test.ts` — pure mapping/style tests if React DOM test harness is unavailable.

## Implementation Steps

### Tests Before

1. Add pure mapping test for criterion-to-tab value.
2. Add style test ensuring each criterion tab class includes inactive color and active border/color tokens.
3. If practical, add React interaction test: click essay annotation with lexical criterion, expect lexical tab state.

### Refactor

4. Export `CRITERION_TAB_VALUE_BY_CRITERION` and/or helper from score sections or a small local module.
5. Extend `CRITERION_STYLES` with `tabClass` or `tabTriggerClass` containing:
   - inactive light background/text/border;
   - `data-[state=active]` stronger background/text/border;
   - dark-mode variants.
6. Convert `CriteriaTabsSection` from `defaultValue` to `value`/`onValueChange`.
7. Add `activeCriterionTab` state in `GradingResults`.
8. Add `onAnnotationSelect` prop through `AnnotatedEssaySection` to `EssayAnnotationView`.
9. On annotation click, if criterion exists, set active tab, set active annotation id, and keep popover accessible.

### Tests After

10. Verify selecting tabs manually still works.
11. Verify clicking a criteria-list error still scrolls to essay.
12. Verify clicking essay error changes tab for all four criteria.

### Regression Gate

```bash
pnpm --filter @writebuddy/web typecheck
pnpm exec tsx --test apps/web/test/*.test.ts
```

## Success Criteria

- [x] Inactive criterion tabs are lightly blue/purple/amber/red.
- [x] Active criterion tab is stronger and visibly bordered.
- [x] Essay highlight click opens the matching criterion tab.
- [x] Existing criteria inline error click-to-scroll keeps working.
- [x] Legacy errors without criterion do not change tab unexpectedly.

## Risk Assessment

- Risk: style classes fight Radix tab defaults. Mitigation: put criterion classes after base classes and test active/inactive tokens.
- Risk: controlled tabs break manual tab switching. Mitigation: use `onValueChange` and keep default initial state.
- Risk: popover trigger click handling changes. Mitigation: do not prevent default; callback only updates React state.

## Security Considerations

- UI-only change. No data exposure change.

---
phase: 1
title: "Confirm Display Contract"
status: completed
priority: P1
dependencies: []
effort: "small"
---

# Phase 1: Confirm Display Contract

## Overview

Confirm the UI contract before changing code: inline errors mean essay-located annotations only. Unmatched examples should not be shown in this panel.

## Requirements

- Functional: Show only examples that align to essay text.
- Functional: Hide inline panel when essay content is missing or no examples match.
- Functional: Preserve other result sections; do not remove `result.errors` from score feedback data.
- Non-functional: Do not weaken quote matching or add fuzzy matching.
- Non-functional: Keep change frontend-scoped unless verification proves backend data is still leaking unmatched examples.

## Architecture

Current flow:

```text
result.errors + essayContent
  -> createEssayAnnotationModel()
  -> model.items includes matched and unmatched items
  -> InlineErrorsSection renders both, plus not-found badge
```

Target flow:

```text
result.errors + essayContent
  -> createEssayAnnotationModel()
  -> matchedInlineItems = model.items.filter(item.matched)
  -> InlineErrorsSection renders matchedInlineItems only
  -> no essayContent or zero matches hides panel
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/GradingResults.tsx`
- Modify if needed: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-results-inline-errors-section.tsx`
- Read-only context: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-annotation-view.tsx`
- Read-only context: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-error-quote-alignment.ts`

## Implementation Steps

1. Verify `GradingResults` is the only caller passing inline items to `InlineErrorsSection`.
2. Confirm saved result/detail routes pass `essayContent` when available and tolerate missing inline panel when not available.
3. Filter matched items in `GradingResults`; do not add broader full-test essay plumbing in this fix.
4. Keep `InlineErrorsSection` defensive for now and keep the `grading.notFoundInEssay` translation key untouched; removing i18n keys is not needed for behavior.

## Success Criteria

- [x] Display contract written in implementation notes or PR summary.
- [x] No backend/schema change required.
- [x] Affected UI files list is final before implementation.

## Risk Assessment

- Risk: Hiding unmatched examples may reduce visible error count for legacy saved results without essay content.
- Mitigation: This is desired for inline panel; general score feedback remains visible elsewhere.

## Unresolved Questions

<!-- Updated: Validation Session 1 - recommended display contract answers applied -->

None.

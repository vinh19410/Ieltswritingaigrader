---
date: 2026-07-02 16:00
session: inline-errors-matched-only
status: resolved
component: apps/web grading results
severity: low
---

# Inline Errors Matched Only

## Context

Executed `plans/260702-1526-inline-errors-match-only-essay/plan.md` in auto mode. The fix was narrow: stop the inline error panel from seeing unmatched annotation items that are hidden in the essay view.

## What Happened

The grading results UI was passing the full annotation model into the inline error panel. That meant the panel could surface side errors that were not actually matched to visible inline text. I added `getMatchedInlineErrorItems(annotationModel)` in `apps/web/src/app/components/grading-results-inline-error-items.ts` and wired `GradingResults.tsx` to use it. The locale copy in `en/common.json` and `vi/common.json` was also updated so `noMatchedAnnotations` no longer implies hidden side errors should be clicked.

Verification passed:

- `node --import tsx --test apps/web/test/grading-results-inline-error-items.test.ts` with 3 passing cases
- `pnpm --filter @writebuddy/web typecheck`
- `pnpm run typecheck`

## Reflection

This was a dumb-but-real UI contract leak. The panel should only ever render matched items, and we were relying on downstream code to ignore the junk. That is exactly how misleading click targets end up in production. The frustrating part is that the bug was small, but the user-facing confusion was not.

## Decisions Made

| Decision | Why | Impact |
|---|---|---|
| Filter at the helper boundary | Keeps `GradingResults.tsx` simple and guarantees the panel only receives matched items | Prevents hidden annotations from leaking into the inline list |
| Return `[]` when the model is missing | Avoids null handling spread across the caller | Stable empty-state behavior |
| Update `noMatchedAnnotations` copy | Old copy pointed users toward a path that no longer exists in this flow | Less confusing empty state in both languages |

## Next Steps

- Keep this behavior stable in future grading-result changes.
- Add a browser-level click-to-scroll test if we touch inline annotation navigation again.

## Unresolved Questions

- None for this fix.

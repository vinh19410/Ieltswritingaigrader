# Phase 02 — Top Share action bar in GradingResults

## Context links

- Parent: [plan.md](./plan.md)
- Depends on: Phase 01
- Issue: #35 approved layout

## Overview

| Field | Value |
|-------|-------|
| Date | 2026-07-20 |
| Priority | P2 |
| Implementation status | pending |
| Review status | pending |

## Key insights

- `GradingResults` is shared by `/results`, submission detail, full-test results, and shared read-only route
- `ResultActionsSection` already owns bottom Share + New Essay
- Top bar must render only when share actions should show

## Requirements

1. First result-level action area: heading left, Share right (stack on small screens)
2. Top Share uses `triggerVariant="default"` and full-width on mobile (`w-full sm:w-auto`)
3. Bottom Share stays outline via existing default
4. Gate both top Share and bottom Share with same visibility rule
5. Do not render empty top bar when share unavailable
6. New Essay remains bottom-only

## Architecture

```
GradingResults
  ScoreDeltaCard?
  TopShareActionBar?  // only if shouldShowResultShareActions
  grid
    ...cards...
    ResultActionsSection  // Share (outline) + New Essay
```

Optional small component colocated in feedback-sections file or GradingResults.

## Related code files

- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/app/components/grading-results-feedback-sections.tsx` (export top bar and/or wire ResultActionsSection)
- Callers unchanged: routes pass existing props

## Implementation steps

1. Add `ResultShareTopBar` (or inline) using i18n heading + prominent Share dialog
2. Place at top of `GradingResults` before score grid
3. Ensure `ResultActionsSection` still receives submissionId + readOnly
4. Visual check: top = filled primary; bottom = outline

## Todo

- [ ] Top bar component
- [ ] Wire into GradingResults
- [ ] Confirm readOnly/no-id hides top + bottom Share

## Success criteria

- Share without scroll when submissionId present and not readOnly
- Shared page `readOnly` shows no Share CTAs
- Responsive stack without covering score cards

## Risk assessment

Medium UX: two CTAs must not fight layout. Mitigate with compact bar and col-span patterns consistent with bottom actions.

## Security considerations

No change to who can enable sharing.

## Next steps

Phase 03 i18n + typecheck.

---
title: "Phase 1: Layout shell & sticky summary header"
status: todo
phase: 1
priority: P1
effort: "1d"
dependencies: []
---

# Phase 1: Layout shell & sticky summary header

## Overview

Establish the v2 page shell for `GradingResults` and add a sticky summary header (overall band gauge + essay
title/task badges + primary actions). Introduce a rendering-context prop so the header appears in full-page
contexts and is suppressed when `GradingResults` is embedded inside Full Test's two-panel grid. This phase sets
the prop contract and outer layout that Phases 2–4 restyle within.

## Requirements

- Functional:
  - New sticky header shows overall band (small radial/badge), essay title + Task/type badges, and actions (Share/Export when available, Revise, New essay).
  - Header is suppressed in Full Test embedded panels; still available on `/results`, submission detail, shared, admin.
  - Actions hidden when `readOnly`; Share/Export only when a `submissionId` + share is allowed (reuse `shouldShowResultShareActions`).
  - Preserve `ResultShareTopBar` `actions` slot integration (Export PDF button injected by submission-detail).
- Non-functional:
  - Sticky uses `position: sticky; top-*` with a solid `bg-card`/`bg-background` and soft bottom border/shadow; must not overlap app nav.
  - Reduced-motion respected; keyboard focusable actions.

## Architecture

- Add a rendering-context prop to `GradingResults`, e.g. `variant?: "page" | "embedded"` (default `"page"`).
  `full-test-results.tsx` `ResultPanel` passes `variant="embedded"` → no sticky header, no page-level title bar.
- New component `grading-results-sticky-header.tsx` exporting `GradingResultsStickyHeader`:
  - Props: `result`, `question?`, `onNewEssay?`, `onReviseEssay?`, `submissionId?`, `readOnly`, `shareActions?: ReactNode`.
  - Left: compact overall band (reuse `RadialScoreDisplay` at small size, or a colored `Badge` via `getBandColorClass`).
  - Center: `question.title` + Task/type badges (reuse label helpers from feedback-sections; extract if needed).
  - Right: actions (Share dialog, Revise, New essay) mirroring `ResultActionsSection`.
- Compose in `GradingResults`: sticky header (page variant) at top; existing `ResultShareTopBar` either folds into the
  header or is kept for the Export-PDF `actions` slot — decide during implementation to avoid duplicate share buttons.
- Keep the existing `space-y-*` / `grid` wrapper as the base; Phases 2–4 adjust inner grid.

## Related Code Files

- Create: `apps/web/src/app/components/grading-results-sticky-header.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx` (add `variant`, render sticky header, wire props)
- Modify: `apps/web/src/app/components/full-test-results.tsx` (`ResultPanel` passes `variant="embedded"`)
- Reference (no change expected): `grading-results-feedback-sections.tsx` (`ResultShareTopBar`, `ResultActionsSection`, label helpers), `share-url-helpers.ts` (`shouldShowResultShareActions`), `radial-score-display.tsx`, `grading-band-color.ts`

## Implementation Steps

1. Add `variant?: "page" | "embedded"` to `GradingResultsProps` (default `"page"`); thread through.
2. Build `grading-results-sticky-header.tsx` reusing band color + radial helpers and existing action controls; export label helpers from feedback-sections if reused (avoid duplication — DRY).
3. Render the sticky header only when `variant === "page"`; keep Export-PDF `actions` integration intact (no duplicate Share).
4. Update `full-test-results.tsx` `ResultPanel` to pass `variant="embedded"`.
5. Verify sticky offset against the app shell/nav on `/results` so it floats correctly without covering content.

## Todo

- [ ] `variant` prop added and threaded
- [ ] `grading-results-sticky-header.tsx` created (band + title + actions)
- [ ] Sticky header suppressed in Full Test embedded panels
- [ ] readOnly hides actions; Share/Export gating preserved
- [ ] No duplicate Share button; Export-PDF slot intact

## Success Criteria

- [ ] `/results`, submission detail, shared, admin render the sticky header; Full Test panels do not.
- [ ] Sticky header stays visible on scroll with correct offset, solid background, no nav overlap.
- [ ] readOnly and share/export gating behave exactly as before.
- [ ] Typecheck/lint pass.

## Risk Assessment

- Sticky offset vs app nav → verify against layout; use a token/const, not a magic number.
- Duplicate share controls (header vs `ResultShareTopBar`) → consolidate; keep the Export-PDF `actions` slot as the single injection point.

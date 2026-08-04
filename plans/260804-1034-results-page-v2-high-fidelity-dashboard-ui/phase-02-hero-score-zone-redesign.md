---
title: "Phase 2: Hero score zone redesign"
status: todo
phase: 2
priority: P1
effort: "0.5-1d"
dependencies: [1]
---

# Phase 2: Hero score zone redesign

## Overview

Restyle the score zone to the v2 hero: a prominent Overall Band gauge card beside a criteria-breakdown card
(four color-coded rows with band number + progress bar). Strengthen visual hierarchy and spacing without
changing data or the band/color logic.

## Requirements

- Functional: overall band gauge (colored ring by band), four criteria rows (TR blue, CC purple, LR amber, GRA red) each with band number + progress bar; keep overall-band disclaimer + band label.
- Non-functional: roomier two-card layout; reuse band-color and radial helpers; no hardcoded hex.

## Architecture

- Modify `OverallBandSection` in `grading-results-score-sections.tsx`:
  - Option A (preferred): split into two sibling cards — left "Overall" gauge card, right "Criteria breakdown" card — matching the Stitch hero; or keep one card with a stronger two-column split.
  - Keep `RadialScoreDisplay`, `CriteriaBar`, `getBandColorClass`, `getBandBarWidthPercent`, band label + disclaimer.
- Ensure it slots into the Phase 1 shell grid; on desktop the hero sits directly under the sticky header.
- `CriteriaBar` visual polish (row spacing, label/number weight) only; keep the same props.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-results-score-sections.tsx` (`OverallBandSection`, `CriteriaBar`)
- Modify (layout slot): `apps/web/src/app/components/GradingResults.tsx` (hero placement in grid)
- Reference: `radial-score-display.tsx`, `grading-band-color.ts`

## Implementation Steps

1. Rework `OverallBandSection` markup to the v2 hero (gauge card + criteria card / strong two-column split).
2. Polish `CriteriaBar` spacing/typography; keep progress-bar animation and color mapping.
3. Adjust hero placement in the `GradingResults` grid so it reads as the top of the report.
4. Verify band label + disclaimer still present and correct.

## Todo

- [x] Overall gauge presented as v2 hero (colored ring)
- [x] Four criteria rows color-coded with band + progress bar
- [x] Disclaimer + band label preserved
- [x] Uses helpers, no hardcoded colors

## Success Criteria

- [x] Hero zone matches the Stitch v2 reference on desktop.
- [x] Band colors/labels identical to current logic across band ranges.
- [x] Typecheck/lint pass; no visual break on mobile (stacks).

## Risk Assessment

- Splitting into two cards changes the grid → coordinate with Phase 1 shell so column spans stay correct on lg/xl.

<!-- Updated: Red Team - RT5 -->
## Red-Team Updates (apply during implementation)

- **RT5 (shared auto-flow grid):** `GradingResults.tsx:108-149` is ONE `grid lg:grid-cols-2` masonry — `OverallBandSection` is a sibling of every other card, and several cards are optional (`:109,112,116,143`). Splitting the hero into two cards adds/removes grid children and **reflows the pairing of all following Phase 3 cards, differently per surface** (optional cards present or not). Treat the hero split as a grid-wide change: give the hero explicit column spans, and hand Phase 5 the job of verifying spans on all five surfaces (with/without optional cards). Do not assume zones restyle independently.

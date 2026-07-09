---
phase: 2
title: "iPad layout & tabs UI"
status: completed
effort: "S"
---

# Phase 2: iPad layout & tabs UI

## Overview

Two layout fixes on the grading result, both CSS/Tailwind class changes only, no logic:

1. **Overall-band section** — on iPad the 4 criterion bars are cramped beside the radial dial because `OverallBandSection` sits inside `GradingResults`' outer `lg:grid-cols-2` while itself using `md:flex-row`. On iPad-portrait/landscape widths (768–1279px) the two-column outer grid + inner row squeezes the bars. Re-balance so bars keep readable width.
2. **Criterion tabs** — force a 2×2 (two-row) layout at tablet widths and reduce trigger padding to reclaim vertical space.

## Requirements

- Functional: no behavior change; tab switching, radial dial, bars unchanged.
- Non-functional: readable on iPad portrait (768px) and landscape (1024–1180px); desktop (`lg+`) unchanged; no horizontal scroll.

## Architecture

`GradingResults` outer grid is `grid gap-4 lg:grid-cols-2` — two columns only kick in at `lg` (1024px). iPad landscape (1024–1180) IS `lg`, so `OverallBandSection` shares a half-width column while its inner `md:flex-row` puts the dial + bars side by side in that half → bars get very little width. Fix options:

- Keep dial+bars stacked (column) until there's enough width — bump the inner switch from `md:flex-row` (768px) to a wider breakpoint so on constrained columns they stack vertically and bars span full column width. Use `xl:flex-row` (1280px) so the side-by-side only appears when the column is genuinely wide, and stack on iPad.

For tabs (`CriteriaTabsSection` `TabsList`): currently `grid-cols-2 md:grid-cols-4`. To force 2 rows × 2 cols on tablet and only go single-row-4 on desktop, change to `grid-cols-2 lg:grid-cols-2 xl:grid-cols-4` (stays 2×2 through iPad, 1×4 on wide desktop). Reduce trigger padding `px-2 py-2` → `px-1.5 py-1.5` (or `py-1`) and keep `text-xs sm:text-sm`.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-results-score-sections.tsx`
  - `OverallBandSection` line 208: `md:flex-row md:items-center` → `xl:flex-row xl:items-center` (stack on iPad, side-by-side only on wide desktop). Verify radial `size={180}` + bars read well stacked; drop dial disclaimer `max-w-64` constraint check.
  - `CriteriaTabsSection` line 273: `TabsList` `grid-cols-2 md:grid-cols-4` → `grid-cols-2 xl:grid-cols-4`.
  - Trigger lines 274/277/280/283: `px-2 py-2` → `px-1.5 py-1.5`.

## Implementation Steps

1. Edit `OverallBandSection` container flex breakpoint to `xl:` so iPad stacks dial above bars (bars full-width).
2. Confirm stacked layout: bars `w-full flex-1` already full width when stacked — good.
3. Edit `TabsList` grid to hold 2×2 until `xl`, then 1×4.
4. Reduce trigger padding to `px-1.5 py-1.5`.
5. Manual check at 768 / 1024 / 1180 / 1440 widths (browser responsive mode or `/ck:preview`).

## Success Criteria

- [ ] iPad portrait (768px): dial stacked above 4 full-width bars; no squeeze.
- [ ] iPad landscape (1024–1180px): bars readable width; tabs render 2 rows × 2 cols.
- [ ] Desktop (≥1280px): dial + bars side-by-side; tabs single row of 4 (unchanged from intent).
- [ ] No horizontal scroll at any tested width; `pnpm --filter @writebuddy/web typecheck` green.

## Risk Assessment

- Changing `md:`→`xl:` may make wide-desktop-but-<1280 (small laptop) stack the dial. Acceptable — stacked is still clean; alternative is `lg:` but that re-introduces the iPad-landscape squeeze. Confirm laptop 1280 looks right.
- Pure class change; rollback = revert the two class strings.

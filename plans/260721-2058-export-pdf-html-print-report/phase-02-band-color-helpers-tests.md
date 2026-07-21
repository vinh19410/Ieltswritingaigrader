---
phase: 2
title: "Band color helpers + tests"
status: pending
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Band color helpers + tests

## Overview

Extract shared IELTS band → Tailwind color class (and optional label key) helpers used by both live score UI and print report, with unit tests for thresholds.

## Requirements

- Functional: thresholds match current web UI: ≥8 green, ≥7 blue, ≥6 yellow, ≥5 orange, else red.
- Functional: `getBandBarWidthPercent(band)` or inline `(band/9)*100` for bars.
- Non-functional: pure functions, no React.

## Architecture

```ts
// grading-band-color.ts
export function getBandColorClass(band: number): string
export function getBandLabelKey(band: number): "excellent" | "good" | "competent" | "modest" | "needsImprovement"
```

Reuse in `grading-results-score-sections.tsx` (replace private `getBandColor` / `getBandLabel`).

## Related Code Files

- Create: `apps/web/src/app/components/grading-band-color.ts`
- Create: `apps/web/test/grading-band-color.test.ts` (node:test like siblings)
- Modify: `apps/web/src/app/components/grading-results-score-sections.tsx`

## Implementation Steps

1. **TDD Red:** tests for bands 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9 → expected classes.
2. Implement helpers.
3. Refactor score sections to import helpers (behavior-preserving).
4. Run focused tests.

## Todo

- [x] Write band color unit tests
- [x] Implement grading-band-color.ts
- [x] Wire score sections
- [x] Tests green

## Success Criteria

- [x] Thresholds documented in tests match UI
- [x] Score sections no longer define private duplicate getBandColor
- [x] `pnpm --filter @writebuddy/web test` (or project test cmd for these files) passes for new tests

## Risk Assessment

Low. Visual regression only if thresholds wrong — tests lock them.

## TDD

Red → Green → Refactor score sections.

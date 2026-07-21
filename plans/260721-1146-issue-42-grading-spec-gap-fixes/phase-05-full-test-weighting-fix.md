---
phase: 5
title: "Full Test weighting fix"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 5: Full Test weighting fix

## Overview

Sửa aggregate band Full Test theo IDP/IELTS: Task 2 gấp đôi Task 1.

## Requirements

- Functional: `roundToNearestHalf((t1 + 2 * t2) / 3)`
- Functional: only when both results present
- Non-functional: extract pure helper if useful for unit test without React

## Architecture

```ts
// current (wrong)
roundToNearestHalf((t1 + t2) / 2)

// correct
roundToNearestHalf((t1 + 2 * t2) / 3)
```

Optional pure export:

```ts
export function fullTestOverallBand(t1: number, t2: number): number {
  return roundToNearestHalf((t1 + 2 * t2) / 3)
}
```

Example: t1=6.0, t2=7.0 → (6+14)/3 = 6.666 → 6.5

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-results.tsx`
- Create: `apps/web/src/app/components/full-test-overall-band.ts` + `.test.ts` (preferred for TDD without component mount)

## Implementation Steps (TDD)

1. Unit tests for matrix: equal bands, T2 higher, T1 higher, half-band rounding.
2. Wire `FullTestResults` to helper.
3. Grep for other wrong average formulas on full-test path.

## Todo

- [ ] Pure helper + tests
- [ ] Update full-test-results.tsx
- [ ] Grep no leftover simple average

## Success Criteria

- [ ] Formula matches official weight
- [ ] Unit tests green

## Risk Assessment

Low code risk; product impact: displayed overall changes vs previous average — intentional.

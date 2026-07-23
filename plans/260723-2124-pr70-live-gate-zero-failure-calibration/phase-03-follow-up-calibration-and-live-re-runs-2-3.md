---
phase: 3
title: "Follow-up calibration and live re-runs 2-3"
status: pending
priority: P1
effort: "4-8h"
dependencies: [2]
---

# Phase 3: Follow-up calibration and live re-runs 2–3

## Overview

Conditional second/third calibration slice driven by phase 2 scoreboard. Still within total **≤3 live full re-runs** (phase 2 used #1). Stop early if gate greens.

## Requirements

- Functional:
  - Branch A (Task1 still dominates): deterministic comparison of model/judge facts vs fixture `sourceFacts` (normalize numbers/units); avoid free-form LLM fact lists as sole fail source.
  - Branch B (Task1 OK, rewrite residual dominates): widen `expectedBandDelta` only with documented ranges; fix keep-example deterministic mismatches.
  - Branch C (grading residual): only if budget remains — per-idea/distinct/feedbackEvidence prompts or fixture expectations; no multi-judge.
- Non-functional:
  - At most two additional full live triads (#2 and #3).
  - Each code change before a live re-run must have unit tests.

## Architecture

```
if gate green after phase2 → skip to phase4
else if Task1 residual high → Branch A → live #2
else if rewrite residual high → Branch B → live #2
else → Branch C light → live #2
if still red and budget → one more targeted slice → live #3
else → phase4 waiver path
```

### Branch A notes

- Prefer gate-side: if judge `omittedFacts` does not match any normalized critical token from fixture list, ignore; fail only on clear omit of numbers in fixture (e.g. `45%`, year `2025`).
- Do not re-open empty-gap Task2 grading policy.

### Branch B notes

- Inspect fixtures: `rewrite-task2-keep-example-001`, `rewrite-task1-*`, `rewrite-task2-injection-001` band deltas.
- `expectedBandDelta` widen is **calibration**, call out in commit + report.
- Example count: use existing `writing-framework-example-count.ts`; fix fixture/original marker parity if keep-example falsely counts.

### Branch C notes

- Lowest ROI in 2-day bound; only if A/B already green enough that grading fails are the majority.

## Related Code Files

- Modify (conditional): `writing-framework-metrics.ts`, fixtures, `writing-framework-example-count.ts`, judge prompt
- Tests: corresponding `*.test.ts`
- Reports: new live-full-gate artifacts

## Implementation Steps

1. Read phase 2 go/no-go; pick Branch A/B/C.
2. Implement smallest change set + unit tests.
3. Live re-run #2 full triad; scoreboard.
4. If red and runs remaining: one more minimal slice + live #3.
5. If green anytime: stop code; phase 4 green path.
6. If red after #3: stop code; phase 4 waiver path.

## Todo

- [ ] Branch selection recorded in report
- [ ] Unit tests for any code change
- [ ] Live re-run #2
- [ ] Live re-run #3 only if needed
- [ ] Hard stop after re-run #3

## Success Criteria

- [ ] Total live full re-runs across plan ≤ 3
- [ ] Gate green **or** residual list ready for waiver
- [ ] injection/canary/band_regression still 0

## Risk Assessment

- Scope creep into product rewrite quality → reject; only fixture/gate.
- Burning both remaining runs on weak Branch C → prioritize A/B first.

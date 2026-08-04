---
title: "Phase 5: Responsive parity & cross-surface verification"
status: todo
phase: 5
priority: P1
effort: "0.5-1d"
dependencies: [1, 2, 3, 4]
---

# Phase 5: Responsive parity & cross-surface verification

## Overview

Bring the v2 layout to mobile parity (design is desktop-only) and verify no regression across all five consumer
surfaces. Final QA gate: typecheck, lint, build, and manual walkthrough on desktop + mobile.

## Requirements

- Functional: every surface renders correctly; Full Test embedded (no sticky header) + tabs work; readOnly hides actions.
- Non-functional: mobile (≤sm) stacks cleanly, no horizontal scroll; sticky header degrades sensibly on mobile.

## Architecture

- Add responsive breakpoints to Phase 1–4 markup: hero two-column → stacked on mobile; sticky header condenses
  (band + title; actions collapse or move) on small screens; rewrite before/after stacks.
- Verify Full Test's own `2xl:grid-cols-2` / tabs still frame the redesigned `GradingResults` (embedded variant).
- No new components expected; refinement of existing classes.

## Related Code Files

- Modify (responsive classes): `GradingResults.tsx`, `grading-results-sticky-header.tsx`, `grading-results-score-sections.tsx`, `grading-results-feedback-sections.tsx`, `grading-full-essay-rewrite-section.tsx`, `grading-upgraded-score-summary.tsx`, `grading-highlighted-rewrite.tsx`
- Verify (no change expected): `routes/_app/results.tsx`, `submission-detail-view.tsx`, `full-test-results.tsx`, `routes/shared.$shareToken.tsx`, `admin-submission-detail-view.tsx`

## Implementation Steps

1. Add/adjust responsive breakpoints so hero, body, and rewrite stack cleanly on mobile.
2. Condense sticky header for small screens; confirm no nav overlap on mobile.
3. Walk through all five surfaces on desktop + mobile widths (transient result, saved replay, Full Test both/one-task, shared readOnly, admin).
4. Run `pnpm --filter web typecheck`, lint, and build; fix regressions (do not weaken tests).
5. Optional visual check via `/ak:preview` or dev server screenshots at desktop + mobile.

## Todo

- [ ] Mobile stacks cleanly; no horizontal scroll
- [ ] Sticky header condensed on mobile; no nav overlap
- [ ] All five surfaces verified (desktop + mobile)
- [ ] Full Test embedded (no header) + tabs verified
- [ ] typecheck + lint + build green

## Success Criteria

- [ ] No regression on any of the five consumer surfaces.
- [ ] Mobile parity matches the intent of the desktop v2 design.
- [ ] `pnpm --filter web typecheck`, lint, and build all pass.

## Risk Assessment

- Sticky header on mobile could overlap app nav or feel heavy → condense or make non-sticky under a breakpoint.
- Full Test two-panel + redesigned hero could crowd at 2xl → verify column spans; fall back to stacked if needed.

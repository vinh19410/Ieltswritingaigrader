---
title: "Results Page v2 High Fidelity Dashboard UI"
description: "Redesign the grading results page (GradingResults hub) to the Stitch v2 dashboard: sticky summary header, hero score zone, polished report body, prominent before/after rewrite. In-place replacement, desktop + mobile, standard + Full Test."
status: pending
priority: P1
effort: "3-4d"
tags: [frontend, ui, results, redesign]
created: 2026-08-04
blockedBy: []
blocks: []
---

# Results Page v2 High Fidelity Dashboard UI

> GitHub issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/127 (`ready to review`)

## Overview

Redesign the essay grading results page to the approved Stitch v2 "high fidelity dashboard" design.
Reference design artifacts: `stitch-exports/results-page-v2-with-rewrite/` (`design.png`, `design.html`, `DESIGN.md`).

`GradingResults` (`apps/web/src/app/components/GradingResults.tsx`) is the single hub rendered by every
results surface — `/results`, submission detail, Full Test (embeds two), shared (readOnly), admin. Redesigning
it and its section components propagates everywhere. This is a **layout + styling refactor**: no backend,
data-shape, grading-logic, error-taxonomy, or i18n-key-contract changes.

**Decisions (user-approved):**
- Rollout: replace existing UI in place (no feature flag / no parallel route).
- Scope: both standard results and Full Test.
- Responsive: ship mobile parity in this plan (design is desktop; adapt to stacked mobile).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Match Stitch v2 layout/hierarchy on desktop while keeping the current design language (theme tokens, criterion colors, Radix/shadcn) | P1 |
| 2 | Add a sticky summary header (overall band + title + actions) that only renders in full-page contexts, not Full Test embedded panels | P1 |
| 3 | Make the improved-rewrite before/after comparison prominent, with the full rewritten essay body preserved | P1 |
| 4 | Preserve every existing interaction and integration (error↔tab linking, share, export PDF, revise, new essay, rewrite fetch/retry, word-count warning, score delta, strengths summary) | P1 |
| 5 | Mobile parity + no regressions across all five consumer surfaces | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Layout shell & sticky summary header](./phase-01-start.md) | Pending |
| 2 | [Phase 2: Hero score zone redesign](./phase-02-hero-score-zone-redesign.md) | Pending |
| 3 | [Phase 3: Report body sections polish](./phase-03-report-body-sections-polish.md) | Pending |
| 4 | [Phase 4: Improved rewrite section redesign](./phase-04-improved-rewrite-section-redesign.md) | Pending |
| 5 | [Phase 5: Responsive parity & cross-surface verification](./phase-05-responsive-parity-and-cross-surface-verification.md) | Pending |

Dependencies: 2→1, 3→1, 4→1, 5→(1,2,3,4). Phase 1 sets the shell/prop contract; 2–4 restyle zones independently; 5 verifies.

## Consumer Surfaces (must not regress)

- `routes/_app/results.tsx` — standard, transient result, revise + new-essay, quota banner, previousResult delta.
- `app/components/submission-detail-view.tsx` — saved submission replay; Export PDF integration via `ResultShareTopBar` `actions`.
- `app/components/full-test-results.tsx` — embeds two `GradingResults` (2xl grid / tabs); **sticky header must be suppressed here**.
- `routes/shared.$shareToken.tsx` — public, `readOnly` (actions hidden).
- `app/components/admin-submission-detail-view.tsx` — admin replay.

## Design Tokens (from theme.css + existing helpers — reuse, do not hardcode hex)

- Surfaces/text: `bg-card`, `text-foreground`, `text-muted-foreground`, `border`, `bg-muted/*`, radius `--radius` (0.625rem).
- Band colors: `grading-band-color.ts` (`getBandColorClass`, `getBandBarWidthPercent`, `getBandLabelKey`) + `radial-score-display.tsx`.
- Criterion colors: `grading-inline-error-criterion-styles.ts` (`CRITERION_STYLES`: blue/purple/amber/red tabs, highlights, badges).
- Error severity: `grading-error-severity.ts` (C/M/m/L). No taxonomy changes.

## Success Criteria

- [ ] Desktop results visually matches the Stitch v2 reference (structure, hierarchy, spacing, colors).
- [ ] Sticky summary header renders in page contexts, is suppressed in Full Test embedded panels, and hides actions in readOnly.
- [ ] Improved-rewrite section shows prominent before→after bands + full 4-paragraph essay body + collocations.
- [ ] All interactions/integrations preserved (see Goal 4) with no console errors.
- [ ] Mobile (≤sm) stacks cleanly; no horizontal scroll; Full Test tabs still work.
- [ ] `pnpm --filter web typecheck`, lint, and build all pass; no regressions on the five surfaces.

## Open Questions

- None blocking. `FullTestResultsSummary` (Full Test average card) is out of scope; keep it visually harmonious but unchanged unless trivial.

<!-- slug: results-page-v2-high-fidelity-dashboard-ui -->

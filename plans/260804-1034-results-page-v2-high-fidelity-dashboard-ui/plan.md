---
title: "Results Page v2 High Fidelity Dashboard UI"
description: "Redesign the grading results page (GradingResults hub) to the Stitch v2 dashboard: sticky summary header, hero score zone, polished report body, prominent before/after rewrite. In-place replacement, desktop + mobile, standard + Full Test."
status: completed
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
data-shape, grading-logic, error-taxonomy, or i18n-key-contract changes. Adding presentational component
props that pass **already-fetched** `result` fields down (e.g. original bands into the rewrite section for the
before→after) is in-scope — it is prop wiring of existing data, not a data-shape change.

**Decisions (user-approved):**
- Rollout: replace existing UI in place (no feature flag / no parallel route).
- Scope: both standard results and Full Test.
- Responsive: ship mobile parity in this plan (design is desktop; adapt to stacked mobile).
- Export PDF: keep the `ResultShareTopBar` `actions` passthrough intact for the in-flight `feat/export-pdf-*` work to inject later; **do not build an Export PDF button in this plan**. No Export PDF UI exists on develop today.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Match Stitch v2 layout/hierarchy on desktop while keeping the current design language (theme tokens, criterion colors, Radix/shadcn) | P1 |
| 2 | Add a sticky summary header (overall band + title + actions) that only renders in full-page contexts, not Full Test embedded panels | P1 |
| 3 | Make the improved-rewrite before/after comparison prominent, with the full rewritten essay body preserved | P1 |
| 4 | Preserve every existing interaction and integration (error↔tab linking, share, revise, new essay, rewrite fetch/retry, word-count warning, score delta, strengths summary) — and keep the `ResultShareTopBar` `actions` passthrough working (no live Export PDF button on develop; slot reserved for in-flight `feat/export-pdf-*`) | P1 |
| 5 | Mobile parity + no regressions across all five consumer surfaces | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Layout shell & sticky summary header](./phase-01-start.md) | Done |
| 2 | [Phase 2: Hero score zone redesign](./phase-02-hero-score-zone-redesign.md) | Done |
| 3 | [Phase 3: Report body sections polish](./phase-03-report-body-sections-polish.md) | Done |
| 4 | [Phase 4: Improved rewrite section redesign](./phase-04-improved-rewrite-section-redesign.md) | Done |
| 5 | [Phase 5: Responsive parity & cross-surface verification](./phase-05-responsive-parity-and-cross-surface-verification.md) | Done |

Dependencies: 2→1, 3→1, 4→1, 5→(1,2,3,4). Phase 1 sets the shell/prop contract. NOTE: `GradingResults` renders one shared `grid lg:grid-cols-2` masonry (`GradingResults.tsx:108-149`), so 2–4 restyle *within a shared grid* — splitting the hero (Phase 2) reflows the following cards; column spans must be re-verified per surface in Phase 5, not treated as fully independent.

## Consumer Surfaces (must not regress)

- `routes/_app/results.tsx` — standard, transient result, revise + new-essay, quota banner, previousResult delta. Inside `_app` shell (has app nav/sidebar; mobile app header `sticky top-0 z-20 md:hidden` — see `app-shell.tsx:45`).
- `app/components/submission-detail-view.tsx` — saved submission replay. Does **not** render `ResultShareTopBar` and has **no** Export PDF button today; renders `GradingResults` directly.
- `app/components/full-test-results.tsx` — embeds two `GradingResults` (2xl grid / tabs); **sticky header must be suppressed here** (embedded variant), and the embedded inner `lg:grid-cols-2` must collapse to one column in the half-viewport panel.
- `routes/shared.$shareToken.tsx` — public, `readOnly`. **Already renders its own `<header>` ("Shared submission" / "WriteBuddy review", `shared.$shareToken.tsx:73-78`) directly above `GradingResults`** — the sticky summary header must not double up here (suppress one). Caller strips `submissionId` → actions inert.
- `app/components/admin-submission-detail-view.tsx` — admin replay; caller strips `submissionId` (+ rewrite fields via denylist) → share/action affordances inert.

## Design Tokens (from theme.css + existing helpers — reuse, do not hardcode hex)

- Surfaces/text: `bg-card`, `text-foreground`, `text-muted-foreground`, `border`, `bg-muted/*`, radius `--radius` (0.625rem).
- Band colors: `grading-band-color.ts` (`getBandColorClass`, `getBandBarWidthPercent`, `getBandLabelKey`) + `radial-score-display.tsx`.
- Criterion colors: `grading-inline-error-criterion-styles.ts` (`CRITERION_STYLES`: blue/purple/amber/red tabs, highlights, badges).
- Error severity: `grading-error-severity.ts` (C/M/m/L). No taxonomy changes.

## Success Criteria

- [x] Desktop results visually matches the Stitch v2 reference (structure, hierarchy, spacing, colors). *(verified structurally via code review; live pixel walkthrough on real data recommended before final human sign-off — see Delivery Verification.)*
- [x] Sticky summary header renders in page contexts, is suppressed in Full Test embedded panels, and hides actions in readOnly.
- [x] Improved-rewrite section shows prominent before→after bands + full 4-paragraph essay body + collocations.
- [x] All interactions/integrations preserved (see Goal 4) with no console errors.
- [x] Mobile (≤sm) stacks cleanly; no horizontal scroll; Full Test tabs still work. *(header non-sticky <md; embedded inner grid collapsed — verified in review.)*
- [x] `pnpm --filter web typecheck` and production compile pass (no `lint` script in repo); unit tests 118/118; no regressions on the five surfaces.

## Delivery Verification

- Automated gates: `pnpm --filter web typecheck` PASS · production compile PASS (`✓ built`) · unit tests **118/118** PASS. No `lint` script exists in the repo (confirmed root + apps/web).
- Code review (`code-reviewer`): APPROVE — 0 Critical; 1 Important (I1 empty grid cell) **fixed** (hero moved before Question); 1 Minor (M1 misleading up-arrow) **fixed**; RT1-RT9 + security invariant all verified. Report: `plans/reports/code-review-260804-1205-results-page-v2.md`.
- Caveat (honest): the five consumer surfaces are auth/data-gated; cross-surface parity was verified via static analysis (prop contracts, spans, variant/readOnly gating) + build, **not** a live browser walkthrough on seeded graded data. A quick visual QA pass on real submissions is recommended before human merge.

## Open Questions

- None blocking. `FullTestResultsSummary` (Full Test average card) is out of scope; keep it visually harmonious but unchanged unless trivial.

## Validation Log

### Verification Results (Full tier — 5 phases)
- Claims checked: 30 (component files, helpers, routes, exported symbols)
- Verified: 30 | Failed: 0 | Unverified: 0
- Components confirmed: `GradingResults`, `full-test-results`, `grading-results-feedback-sections` (`ResultShareTopBar`/`ResultActionsSection`/`QuestionSummarySection`/`AnnotatedEssaySection`), `grading-results-score-sections` (`OverallBandSection`/`CriteriaBar`/`CriteriaTabsSection`/`ScoreDetail`), `grading-full-essay-rewrite-section`, `grading-upgraded-score-summary` (`GradingUpgradedScoreSummary`), `grading-highlighted-rewrite` (`HighlightedRewrite`), `grading-criteria-inline-errors`, `essay-annotation-view`, `grading-sub-criteria-grid`, `radial-score-display` (`RadialScoreDisplay`), `submission-detail-view`, `admin-submission-detail-view`.
- Helpers confirmed: `getBandColorClass`/`getBandBarWidthPercent`/`getBandLabelKey`, `CRITERION_STYLES`, `grading-error-severity`, `shouldShowResultShareActions`, `grading-rewrite-section-display-model`.
- Handlers confirmed in `GradingResults.tsx`: `handleAnnotationSelect`, `scrollToAnnotation`.
- Routes confirmed: `apps/web/src/routes/_app/results.tsx`, `apps/web/src/routes/shared.$shareToken.tsx` (plan writes route paths relative to `apps/web/src/`, component paths relative to `apps/web/src/app/` — both resolve; no rename).
- No pre-existing `variant` prop on `GradingResults` — Phase 1 introduces it cleanly.
- **Correction (post red-team):** the verification checked file/symbol *existence*, not *wiring*. Red-team found the `ResultShareTopBar` `actions` slot is **never passed** on develop (`GradingResults.tsx:99` is the only caller and omits it) and there is **no Export PDF UI** — so the earlier "Export PDF integration to preserve" framing was inaccurate and is corrected in Consumer Surfaces / Goal 4 / Red Team Review.

### Interview
- Skipped. Plan records user-approved decisions (in-place rollout, standard+Full Test scope, mobile parity in-scope) and "Open Questions: None blocking". Two deferred choices (sticky-header vs `ResultShareTopBar` consolidation; hero two-card vs single-card split) are low-risk reversible styling calls the plan already gives a preferred option for — left to implementation, not user decisions.

### Whole-Plan Consistency Sweep
- Re-read `plan.md` + all 5 phase files. Component/symbol names consistent across phases; no stale/renamed APIs, no rejected assumptions lingering, no duplicate embedded contracts.
- Only nuance: route paths relative to `apps/web/src/` vs component paths relative to `apps/web/src/app/` — stylistic shorthand, both verified to resolve. Not a contradiction.
- Unresolved contradictions: none.

## Red Team Review

3 hostile reviewers (Assumption Destroyer, Failure Mode Analyst, Security Adversary), 3-5 phase tier. All accepted findings carry `file:line` evidence (evidence filter passed). Reports in `plans/reports/redteam-260804-1052-*.md`.

### Accepted (applied to plan)

- **RT1 — Export PDF slot is phantom on develop** (all 3 reviewers; `GradingResults.tsx:99` omits `actions`, no Export PDF UI, client PDF removed per `advise-260726-2140-remove-grading-pdf-keep-auto-email.md`). **User decision:** keep the `actions` passthrough for in-flight `feat/export-pdf-*`; do **not** build Export PDF here. Corrected Goal 4, Consumer Surfaces, Phase 1.
- **RT2 — before→after needs original bands** (`grading-upgraded-score-summary.tsx:20-28` has only upgraded bands; `GradingResults.tsx:139-140` passes only upgraded). Thread original bands from already-fetched `result` down as new presentational props; use `getBandColorClass` for the new band (no forced green / no hardcoded hex). Phase 4.
- **RT3 — dedup ALL page actions, not just Share** (`GradingResults.tsx:143-148` still renders `ResultActionsSection` Revise/New even after header adds them). In page variant, one owner for Revise/New/Share. Phase 1.
- **RT4 — sticky header mount surfaces + shared double-header + per-surface offset + mobile collision** (`shared.$shareToken.tsx:73-78` own header; `_app` vs standalone shared vs `/admin` shells differ; app mobile header `app-shell.tsx:45` `sticky top-0 z-20 md:hidden`). Enumerate mount surfaces; suppress one header on shared; results header **non-sticky under `md`** to avoid app mobile header collision; share a header-height token. Phase 1 + 5.
- **RT5 — single shared auto-flow grid** (`GradingResults.tsx:108-149` one `grid lg:grid-cols-2`). Hero split reflows following cards; verify column spans per surface. Phase 2 + 5.
- **RT6 — embedded variant must also collapse inner grid** (embedded panel ~half viewport but inner `lg:grid-cols-2` stays; `full-test-results.tsx` two-panel). Embedded variant → single-column inner grid. Phase 1 + 5.
- **RT7 — error→tab magic-string contract** (`grading-criterion-tab-values.ts`, `grading-annotation-selection.ts`, `activeHighlightClass` in `grading-inline-error-criterion-styles.ts`). Phase 3 is visual-only; do NOT rename these values/classes. Phase 3.
- **RT8 — `scroll-mt` vs new header** (`essay-annotation-view.tsx:211` `scroll-mt-24`). Scroll offset must account for the sticky header height (shared token). Phase 3.
- **RT9 — empty essay-panel chrome** (`grading-highlighted-rewrite.tsx:14-15` returns null when not exactly 4 paragraphs; gate at `grading-full-essay-rewrite-section.tsx:132`). Don't render the new light panel wrapper when `HighlightedRewrite` is null. Phase 4.
- **RT10 — private label helpers** (`getTaskLabel`/`formatEssayTypeLabel` private in `grading-results-feedback-sections.tsx`). Export before reuse (DRY). Phase 1.

### Security invariant (defense-in-depth — do NOT weaken)

readOnly safety on shared/admin rests on **four** layers, not just `readOnly`: (1) callers strip `submissionId` (`shared.$shareToken.tsx:81`; admin denylist strips `submissionId` + rewrite fields); (2) `if (readOnly) return null` in `ResultActionsSection` (`grading-results-feedback-sections.tsx:157`); (3) action callbacks absent on readOnly; (4) `ShareSubmissionDialog` requires a real `submissionId`. The new sticky header must receive a **gated** value (`showShareActions ? result.submissionId : undefined`) and internally guard `if (readOnly) return null` — it must NOT reconstruct gating from a raw `submissionId`. Verify in Phase 1 + 5 (incl. Full Test embedded panels where a result may carry `submissionId`).

### Whole-Plan Consistency Sweep (post red-team)
- Re-read `plan.md` + all 5 phase files after applying findings. Export-PDF framing reconciled across Overview/Goal 4/Consumer Surfaces/Phase 1/Validation Log. before→after prop-threading reconciled between Overview ("no data-shape change" nuance) and Phase 4. "Zones independent" wording replaced with shared-grid reality in Phases table + Phase 2/5.
- Unresolved contradictions: none.

<!-- slug: results-page-v2-high-fidelity-dashboard-ui -->

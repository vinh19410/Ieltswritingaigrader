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
  - New sticky header shows overall band (small radial/badge), essay title + Task/type badges, and actions (Share when available, Revise, New essay).
  - Header is suppressed in Full Test embedded panels; still available on `/results`, submission detail, shared, admin.
  - Actions hidden when `readOnly`; Share only when a `submissionId` + share is allowed (reuse `shouldShowResultShareActions`).
  - Keep the `ResultShareTopBar` `actions` passthrough working (currently unused on develop; reserved for in-flight `feat/export-pdf-*`). No Export PDF button is built here — see RT1 below.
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
- Compose in `GradingResults`: sticky header (page variant) at top; consolidate the existing `ResultShareTopBar` /
  `ResultActionsSection` controls so Share/Revise/New render exactly once (RT3). Preserve the `actions` passthrough prop.
- Keep the existing `space-y-*` / `grid` wrapper as the base; Phases 2–4 adjust inner grid.

## Related Code Files

- Create: `apps/web/src/app/components/grading-results-sticky-header.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx` (add `variant`, render sticky header, wire props)
- Modify: `apps/web/src/app/components/full-test-results.tsx` (`ResultPanel` passes `variant="embedded"`)
- Reference (no change expected): `grading-results-feedback-sections.tsx` (`ResultShareTopBar`, `ResultActionsSection`, label helpers), `share-url-helpers.ts` (`shouldShowResultShareActions`), `radial-score-display.tsx`, `grading-band-color.ts`

## Implementation Steps

1. Add `variant?: "page" | "embedded"` to `GradingResultsProps` (default `"page"`); thread through.
2. Build `grading-results-sticky-header.tsx` reusing band color + radial helpers and existing action controls; export label helpers from feedback-sections if reused (avoid duplication — DRY).
3. Render the sticky header only when `variant === "page"`; ensure Share/Revise/New render once (RT3); keep the `actions` passthrough intact.
4. Update `full-test-results.tsx` `ResultPanel` to pass `variant="embedded"`.
5. Verify sticky offset against the app shell/nav on `/results` so it floats correctly without covering content.

## Todo

- [ ] `variant` prop added and threaded
- [ ] `grading-results-sticky-header.tsx` created (band + title + actions)
- [ ] Sticky header suppressed in Full Test embedded panels
- [ ] readOnly hides actions; Share gating preserved (gated value passed to header, not raw id)
- [ ] Share/Revise/New render exactly once in page variant; `actions` passthrough intact

## Success Criteria

- [ ] `/results`, submission detail, shared, admin render the sticky header; Full Test panels do not.
- [ ] Sticky header stays visible on scroll with correct offset, solid background, no nav overlap.
- [ ] readOnly and share/export gating behave exactly as before.
- [ ] Typecheck/lint pass.

## Risk Assessment

- Sticky offset vs app nav → verify against layout; use a token/const, not a magic number.
- Duplicate share controls (header vs `ResultShareTopBar`) → consolidate; keep the `actions` slot passthrough intact.

<!-- Updated: Red Team - RT1/RT3/RT4/RT6/RT10 + security invariant -->
## Red-Team Updates (apply during implementation)

- **RT1 (Export PDF):** there is **no** Export PDF button on develop and `submission-detail-view.tsx` does not render `ResultShareTopBar`. Do NOT build Export PDF. Just keep the `ResultShareTopBar` `actions` prop passthrough working (default `undefined`) so `feat/export-pdf-*` can inject later. Drop any "consolidate Export PDF injection" work.
- **RT3 (dedup ALL actions):** the header takes Share **and** Revise **and** New-essay, but `GradingResults.tsx:143-148` still renders `ResultActionsSection` with the same three. In `variant="page"`, make the sticky header the single owner of Revise/New/Share and suppress `ResultActionsSection` (or vice-versa) — no button rendered twice. `variant="embedded"` keeps today's `ResultActionsSection` behavior.
- **RT4 (mount surfaces + offset):** sticky header mounts on `/results`, submission-detail, admin. On `shared.$shareToken.tsx` the route already renders its own `<header>` (`:73-78`) — either pass a prop to suppress the in-component sticky header there, or drop the route header; do not show two. Make the results header **non-sticky below `md`** (app-shell mobile header is `sticky top-0 z-20 md:hidden`, `app-shell.tsx:45`) to avoid stacking/z-index fight; expose the header height as a shared token/const (reused by RT8 scroll offset).
- **RT6 (embedded inner grid):** `variant="embedded"` must also collapse the inner `lg:grid-cols-2` (`GradingResults.tsx:108`) to a single column so the half-viewport Full Test panel doesn't crowd/overflow at 2xl — suppressing only the header is not enough.
- **RT10 (label helpers):** `getTaskLabel`/`formatEssayTypeLabel` are private in `grading-results-feedback-sections.tsx`; export them before reuse (DRY) instead of duplicating.
- **Security invariant:** pass the header a **gated** value `showShareActions ? result.submissionId : undefined` (not raw `submissionId`) and guard `if (readOnly) return null` inside the header's action cluster. Do NOT reconstruct gating from a raw id. See plan.md → Red Team Review → Security invariant.

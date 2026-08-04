---
title: "Phase 4: Improved rewrite section redesign"
status: todo
phase: 4
priority: P1
effort: "0.5-1d"
dependencies: [1]
---

# Phase 4: Improved rewrite section redesign

## Overview

Redesign the improved-rewrite section into the v2 prominent block: (a) a bold BEFORE→AFTER band comparison,
(b) the full rewritten essay body on a light readable panel, (c) the key-collocations list. All data and fetch
logic stay as-is; this is presentation only.

## Requirements

- Functional (unchanged behavior):
  - Loading / error / retry states preserved (`requestView`, `handleRetry`, cache-vs-endpoint model).
  - Renders for cached replay (saved/shared) and live fetch; returns null when neither available.
  - Full 4-paragraph essay body with collocation highlights (`HighlightedRewrite`) stays visible.
  - Collocation list (phrase + phonetic + Vietnamese meaning) preserved.
- Non-functional: before/after is the visual anchor; essay panel readable (light bg, comfortable line spacing).

## Architecture

- `grading-full-essay-rewrite-section.tsx`: keep query/state/guards; restyle the render tree only.
  - Order inside the card: (a) before→after summary, (b) essay body panel, (c) collocations.
- `grading-upgraded-score-summary.tsx` (`GradingUpgradedScoreSummary`): redesign into the prominent
  before→after — old overall band (muted) → large green new band, plus four criteria old→new with green up-arrows.
  Reuse band-color helpers; keep the same props (`upgradedBands`, `upgradedOverallBand`, `wordCount`).
- `grading-highlighted-rewrite.tsx` (`HighlightedRewrite`): wrap the 4 paragraphs in a light readable panel;
  keep the exactly-4-paragraph structure and collocation highlight tokens.
- `CollocationList` restyle only.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` (render tree, section styling)
- Modify: `apps/web/src/app/components/grading-upgraded-score-summary.tsx` (prominent before→after)
- Modify: `apps/web/src/app/components/grading-highlighted-rewrite.tsx` (light essay panel)
- Reference: `grading-rewrite-section-display-model.ts` (do not change logic), `grading-band-color.ts`

## Implementation Steps

1. Redesign `GradingUpgradedScoreSummary` into the side-by-side before→after with arrow + green up-arrows per criterion.
2. Restyle `HighlightedRewrite` into a light, well-spaced essay panel; keep 4-paragraph split + highlight pills.
3. Reorder + restyle the section card in `grading-full-essay-rewrite-section.tsx` (before→after, essay, collocations); keep loading/error/retry untouched.
4. Verify replay (saved/shared) and live-fetch paths still render, and null-return case still holds.

## Todo

- [ ] Before→after redesigned and prominent (old→new overall + per-criterion up-arrows)
- [ ] Full essay body preserved on a light readable panel
- [ ] Collocation list preserved/restyled
- [ ] Loading/error/retry + cache/live/null paths unchanged

## Success Criteria

- [ ] Rewrite section matches the Stitch v2 reference (before/after prominent, essay body present, collocations below).
- [ ] Cached replay and live fetch both render correctly; retry still works.
- [ ] Typecheck/lint pass.

## Risk Assessment

- Touching `GradingUpgradedScoreSummary` props/logic could break replay → restyle markup only, keep display-model helpers; only additive props allowed (see RT2).

<!-- Updated: Red Team - RT2/RT9 -->
## Red-Team Updates (apply during implementation)

- **RT2 (before→after needs original bands — CRITICAL):** `GradingUpgradedScoreSummary` currently receives only the NEW bands (`upgradedBands`, `upgradedOverallBand`, `wordCount`; `grading-upgraded-score-summary.tsx:20-28`) and `GradingResults.tsx:139-140` passes only those. A true old→new comparison is impossible without the ORIGINAL bands. Fix: **add** presentational props (e.g. `originalBands`, `originalOverallBand`) sourced from the already-fetched `result` (e.g. `result.overallBand` + criteria bands) and thread them through `GradingFullEssayRewriteSection` → `GradingUpgradedScoreSummary`. This is additive prop wiring of existing data — NOT a data-shape/backend change (allowed per plan Overview). Do NOT fabricate a baseline. Colour the NEW band with `getBandColorClass` (RT2/M2) — do not force green, which is wrong for low bands and violates "no hardcoded hex". Re-verify cached replay (saved/shared) and live-fetch still render after adding props.
- **RT9 (empty essay-panel chrome):** `HighlightedRewrite` returns null when the essay is not exactly 4 paragraphs (`grading-highlighted-rewrite.tsx:14-15`), but the section only gates on `fullEssayRewrite &&` (`grading-full-essay-rewrite-section.tsx:132`). Do NOT render the new light essay-panel wrapper (header/border/padding) when `HighlightedRewrite` would render null — otherwise an empty chrome box appears. Guard the wrapper on real rendered content.

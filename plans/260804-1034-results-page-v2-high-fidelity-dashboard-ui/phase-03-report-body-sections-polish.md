---
title: "Phase 3: Report body sections polish"
status: todo
phase: 3
priority: P1
effort: "0.5-1d"
dependencies: [1]
---

# Phase 3: Report body sections polish

## Overview

Apply v2 spacing and visual polish to the report body: Question prompt card, Annotated essay card, and the
Criteria detail tabs. Increase breathing room and hierarchy while preserving every interaction — especially the
essay-highlight ↔ criterion-tab linking and the collapse/expand affordances.

## Requirements

- Functional (must not regress):
  - Error highlight click → scroll + 1.8s flash + switches to the correct criterion tab (`scrollToAnnotation` / `handleAnnotationSelect`).
  - Criteria tabs: active tab uses its criterion color; per-tab error count badge; severity-sorted error list with "show more".
  - Question prompt collapse/expand; annotated-essay matched-count badge; strengths summary card when present.
- Non-functional: v2 spacing (`space-y`/`gap`) and card polish; reuse `CRITERION_STYLES` and severity styles.

## Architecture

- Restyle within existing components; keep props/handlers unchanged:
  - `QuestionSummarySection`, `AnnotatedEssaySection` in `grading-results-feedback-sections.tsx`.
  - `CriteriaTabsSection`, `ScoreDetail`, `CriteriaBar`, list rows in `grading-results-score-sections.tsx`.
  - `CriteriaInlineErrors` (severity badges C/M/m/L) and `essay-annotation-view.tsx` highlight styling — visual only.
- Adjust the middle grid spacing in `GradingResults` (part of Phase 1 shell) so cards are less dense.
- Do not change: annotation model, error matching, severity taxonomy, i18n keys.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-results-feedback-sections.tsx` (`QuestionSummarySection`, `AnnotatedEssaySection`)
- Modify: `apps/web/src/app/components/grading-results-score-sections.tsx` (`CriteriaTabsSection`, `ScoreDetail`, rows)
- Modify (spacing): `apps/web/src/app/components/GradingResults.tsx`
- Reference/visual-only: `grading-criteria-inline-errors.tsx`, `grading-inline-error-criterion-styles.ts`, `grading-error-severity.ts`, `essay-annotation-view.tsx`, `grading-sub-criteria-grid.tsx`

## Implementation Steps

1. Polish Question + Annotated essay cards (spacing, header, badges); keep collapse + matched-count badge.
2. Polish Criteria tabs + `ScoreDetail` (score badge, strengths/weaknesses/suggestions blocks) with v2 spacing; keep criterion colors and severity list.
3. Tune middle-grid gaps in `GradingResults` for the roomier v2 feel.
4. Manually verify error↔tab linking and tab color states after restyle.

## Todo

- [ ] Question + annotated essay cards polished; collapse + count badge intact
- [ ] Criteria tabs restyle; active color + count badge + severity list intact
- [ ] Error highlight ↔ tab linking still works (scroll + flash + tab switch)
- [ ] Spacing feels roomier; no layout break

## Success Criteria

- [ ] All body interactions verified working (linking, collapse, show-more, tab switch).
- [ ] Severity badges (C/M/m/L) and criterion colors unchanged in meaning.
- [ ] Typecheck/lint pass.

## Risk Assessment

- Restyle accidentally breaks the `id`-based scroll target or flash class → keep annotation ids/classes; visual-only changes.

<!-- Updated: Red Team - RT7/RT8 -->
## Red-Team Updates (apply during implementation)

- **RT7 (error→tab magic-string contract):** the error-highlight→criterion-tab switch is a magic-string contract across three files — the tab values in `grading-criterion-tab-values.ts`, the selection mapping in `grading-annotation-selection.ts`, and the flash class `activeHighlightClass` in `grading-inline-error-criterion-styles.ts`. Phase 3 is **visual-only**: do NOT rename these values/classes or the linking + flash break silently (CI stays green). If a class must change for styling, update all three call sites together.
- **RT8 (scroll offset vs new sticky header):** `essay-annotation-view.tsx:211` uses `scroll-mt-24`, which does not account for the new sticky header height. Bump the scroll margin to header-height + margin using the shared header-height token from Phase 1 (RT4) so scrolled-to annotations aren't hidden under the header (esp. short essays).

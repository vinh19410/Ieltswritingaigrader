---
phase: 1
title: "Repro-first fix of annotated-essay empty state"
status: pending
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Repro-first fix of annotated-essay empty state

## Overview

Fix the results-page annotated-essay card so a graded essay with zero error annotations shows a neutral no-errors message instead of the "Chưa khớp được chú thích inline trong bài" mismatch warning. Test-first: a failing component test reproduces the prod symptom before any production change.

## Requirements

- Functional:
  - `model.items.length === 0` (API shipped `errors: []`): render neutral message from new i18n key `grading.noErrorAnnotations`; the warning banner `grading.noMatchedAnnotations` must not render; no warning badge.
  - `model.items.length > 0 && model.matchedCount === 0`: keep the existing warning banner (legacy results with paraphrased quotes that predate server alignment).
  - `model.matchedCount > 0`: unchanged behavior.
- Non-functional: web display layer only; no API contract change; no change to `findEssayQuoteMatches` / `createEssayAnnotationModel` semantics.

## Architecture

- `AnnotatedEssaySection` (`apps/web/src/app/components/grading-results-feedback-sections.tsx:78-122`) branches on the annotation model it already receives:
  - `items.length === 0` → neutral paragraph (muted style, no TriangleAlert icon).
  - `items.length > 0 && matchedCount === 0` → existing warning banner.
- `EssayAnnotationModel` already exposes `items` and `matchedCount`; no model change.
- i18n: add `grading.noErrorAnnotations` to `apps/web/src/i18n/locales/vi/common.json` and `en/common.json` (vi: "Chưa có chú thích nào cho bài viết này.", en: "No inline annotations are available for this essay."). Neutral wording covers both zero-error producers: the model returned no errors AND the model returned errors whose quotes server alignment dropped. `AnnotatedEssaySection` renders the message through `t(...)`.
- Test i18n integrity: the component test must `readFileSync` the real `vi/common.json` and `en/common.json` locale files (in addition to rendering) and assert the new key exists in both, so a forgotten locale key fails the suite instead of passing against inline stub resources.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-results-feedback-sections.tsx`
- Modify: `apps/web/src/i18n/locales/vi/common.json`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Create: `apps/web/test/grading-annotated-essay-empty-state.test.tsx`

## Implementation Steps (TDD)

1. Write the failing repro test `apps/web/test/grading-annotated-essay-empty-state.test.tsx`, mirroring the pattern in `apps/web/test/grading-logic-analysis-section.test.tsx` (node:test + `renderToStaticMarkup` + local i18next instance with vi resources). Cases:
   1. `errors: []` → rendered markup must NOT contain the `noMatchedAnnotations` text and MUST contain the `noErrorAnnotations` text (reproduces issue #257; red before fix).
   2. `errors` with one category/example whose quote is absent from `content` → warning `noMatchedAnnotations` text present (guards the legacy edge case).
   3. `errors` with a matching quote → neither banner renders, highlight span present.
   - Run it before fixing and record the red result: `pnpm --filter @writebuddy/web test -- test/grading-annotated-essay-empty-state.test.tsx` (or the workspace equivalent).
2. Implement the branch in `AnnotatedEssaySection` per Architecture.
3. Add the two i18n keys.
4. Re-run the new test (green), then broaden: `pnpm --filter @writebuddy/web test` and `pnpm run typecheck`.

## Success Criteria

- [x] Red test recorded before the fix (issue reproduced deterministically)
- [x] New test green after fix; full web test suite green
- [x] Typecheck passes
- [x] No unrelated file touched

## Risk Assessment

- Low blast radius: single card + i18n keys. Risk: an i18n key typo → caught by typecheck of `resources` type (project types locale JSON) and the test resources mirror production keys.
- Assumption on watch: root cause is `errors: []` shipping. If the repro test (case 1) passes without the fix, the diagnosis is wrong — stop and re-investigate before changing behavior.

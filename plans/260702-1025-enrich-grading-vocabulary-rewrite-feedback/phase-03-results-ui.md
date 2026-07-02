---
phase: 3
title: "Results UI"
status: completed
priority: P2
dependencies: [1, 2]
---

# Phase 3: Results UI

## Overview

Render vocabulary enhancements immediately and make full-essay rewrite a user-triggered section in the result experience while preserving current `GradingResults` callers: normal `/results`, saved submission detail, and Full Test results.

## Requirements

- Functional: show vocabulary enhancements as learner-friendly term cards/list.
- Functional: show a full essay rewrite section that displays cached rewrite when present and otherwise offers a generate action.
- Functional: call the on-demand rewrite endpoint with `submissionId`, then update the visible result without requiring a page reload.
- Functional: hide sections when optional fields are absent.
- Non-functional: mobile-safe layout, no horizontal overflow, no result-card nesting that fights existing layout.
- Non-functional: keep UI tone concise; no in-app explanation of internal schema or roadmap.

## Architecture

Follow existing result component split. Add small components under `apps/web/src/app/components/`, import them into `GradingResults.tsx`, and render full-width after paragraph feedback. The `GradingResult` type should pick up new optional fields from contracts automatically. The rewrite section needs a `submissionId`; fresh grading results get it from the API, saved submission detail can use the reconstructed result metadata, and Full Test task results each carry their own id.

## Related Code Files

- Create: `apps/web/src/app/components/grading-vocabulary-enhancements-section.tsx`
- Create: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/app-flow-store.ts`
- Modify: `apps/web/src/app/components/full-test-results.tsx`
- Modify: `apps/web/src/app/components/submission-detail-view.tsx`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`
- Read: `apps/web/src/app/components/grading-paragraph-feedback-section.tsx`
- Read: `apps/web/src/app/components/grading-results-feedback-sections.tsx`

## Implementation Steps

1. Build `GradingVocabularyEnhancementsSection`:
   - returns `null` for empty/absent array
   - lists term, Vietnamese meaning, and blank sentence
   - uses existing `Card`, `Badge`, and compact typography
2. Build `GradingFullEssayRewriteSection`:
   - returns `null` when no `submissionId` is available
   - displays cached `fullEssayRewrite` when present
   - shows a generate button when rewrite is absent
   - shows loading/error states for the on-demand call
   - uses `Collapsible` so a long rewrite does not dominate first viewport
   - keeps whitespace readable with `whitespace-pre-line`
3. Add `generateFullEssayRewrite(submissionId)` to `api-client.ts`, returning the typed rewrite endpoint response.
4. Wire both sections into `GradingResults.tsx` after paragraph feedback.
5. Add an optional `onFullEssayRewriteGenerated` callback or equivalent local update path so normal results and Full Test results can update memory state after generation.
6. For saved submission detail, update local display immediately and invalidate/refetch the submission detail query when practical.
7. Add i18n keys under `grading` in EN/VI common locale files.
8. Check all `GradingResults` callers still compile:
   - normal results route
   - submission detail
   - full-test results
9. Keep app-flow storage display-safe: do not store essay text beyond existing flow.

## Success Criteria

- [ ] Sections render only when data exists.
- [ ] Rewrite generation is not called until the user explicitly clicks the generate action.
- [ ] Rewrite section handles cached, loading, success, and error states.
- [ ] Normal results, saved submission detail, and Full Test result views typecheck.
- [ ] Long rewrite does not push actions off-screen on mobile without a collapse control.
- [ ] No hardcoded English labels where existing result UI uses i18n.
- [ ] No new UI library dependency.

## Risk Assessment

- Risk: `GradingResults` grid becomes visually crowded. Mitigation: full-width sections below existing score/feedback rows, collapsible rewrite.
- Risk: Full Test persisted browser result misses new fields. Mitigation: fields are optional and JSON persistence keeps unknown fields in the result object.
- Risk: user clicks generate before a result has a persisted id. Mitigation: hide rewrite generate action unless `submissionId` exists.

<!-- Updated: Validation Session 1 - rewrite UI generates on demand -->

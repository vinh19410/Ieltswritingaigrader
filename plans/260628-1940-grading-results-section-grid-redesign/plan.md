---
title: Grading Results Section Grid Redesign
description: >-
  Redesign normal essay results into a two-column section grid with question
  summary, annotated essay, inline error navigation, overall band, and
  full-width criteria tabs.
status: pending
priority: P2
branch: develop
tags:
  - frontend
  - ux
  - feedback
blockedBy:
  - 260703-0942-results-summary-custom-image
  - 260704-1706-inline-errors-criterion-color-navigation
  - 260704-2029-auto-lazy-improved-essay-collocations
blocks: []
created: '2026-06-28T12:41:16.283Z'
createdBy: 'ck:plan'
source: skill
---

# Grading Results Section Grid Redesign

## Overview

Redesign the normal `/results` page from one long stacked result page into a section grid:

```text
Row 1: [Question summary]          [Overall band]
Row 2: [Annotated essay]           [Inline errors]
Row 3: [4 criteria tabs, full width]
```

Core interaction: clicking an inline error on the right scrolls to the matching annotation in the essay on the left and applies temporary highlight. Clicking the annotation itself opens the existing correction/explanation Popover.

## Scope

- In scope: normal essay results route (`/_app/results`) and reusable `GradingResults` behavior.
- In scope: preserve `SubmissionDetailView` reuse by keeping `essayContent` support.
- Out of scope: Full Test result essay annotations, API/contract changes, durable history, new grading fields.
- Out of scope: two-way sync from annotation back to error list.

## Key Decisions

- Use existing `selectedQuestion` for published prompt summary; capture a display-safe `resultQuestionSummary` from `GradingResponse.essay` before stripping `essay` so `/submit/custom` can still show the question.
- Keep 2 sections per row on desktop, 1 column on mobile.
- Keep criteria tabs full width because 4 IELTS criteria labels are too cramped in half-width.
- Centralize annotation matching so essay spans and error list share the same ids.
- Refactor `GradingResults.tsx` enough to keep files readable; no `Enhanced` clone files.

## Related Plans / Overlaps

| Plan | Relationship | Handling |
| --- | --- | --- |
| `260610-1618-deeper-feedback-inline-annotation-smart-revision` | Completed prerequisite for annotation + revision state | Reuse its store and annotation component decisions |
| `260610-2033-annotation-red-bg-correction-suggestion` | Still marked pending but current code already reflects it | Do not block; avoid reverting annotation popover/highlight style |
| `260528-2101-submission-history` | Reuses `GradingResults` in `SubmissionDetailView` | Preserve prop compatibility and essay-content rendering |
| `260703-0942-results-summary-custom-image` | New result-summary cleanup changes final `/results` UI | Run remaining verification after this plan lands |
| `260704-2029-auto-lazy-improved-essay-collocations` | New result-section replacement removes vocabulary display, hides paragraph feedback, and changes rewrite behavior | Run this plan's remaining verification after the newer shared `GradingResults` changes land |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Data And Component Boundaries](./phase-01-data-and-component-boundaries.md) | Completed |
| 2 | [Section Grid Layout And Error Navigation](./phase-02-section-grid-layout-and-error-navigation.md) | Completed |
| 3 | [Verification And Docs](./phase-03-verification-and-docs.md) | Pending |

## Dependencies

- Existing `EssayAnnotationView` and `getUnmatchedErrors` behavior.
- Existing and planned Zustand result state: `selectedQuestion`, `revisionEssayContent`, `previousGradingResult`, `resultQuestionSummary`.
- Existing Radix/shadcn wrappers: `Card`, `Tabs`, `Popover`, `Button`, `Badge`.

## Acceptance Criteria

- `/results` shows section grid exactly as approved.
- Desktop `xl+`: two sections per row for summary/band and essay/errors.
- Mobile/tablet: sections stack without horizontal overflow.
- Click matched error on right scrolls to annotation in essay and temporarily highlights it.
- Click annotation in essay opens correction/explanation Popover.
- Unmatched errors remain visible but cannot trigger scroll.
- 4 criteria tabs remain present and full width.
- `SubmissionDetailView` still renders results with essay annotations.
- `pnpm --filter @writebuddy/web typecheck` passes.

## Validation Log

### Session 1 - 2026-06-28
**Trigger:** `/ck:plan validate`
**Questions asked:** 0 interactive questions. Validation deltas were evidence-backed and did not require reversing user decisions.

#### Verification Results
- **Tier:** Standard (3 phases)
- **Claims checked:** 30
- **Verified:** 30 | **Failed:** 0 | **Unverified:** 0

#### Representative Checks
1. [Fact Checker] `apps/web/src/app/components/GradingResults.tsx` exists and exports `GradingResults` - verified at `apps/web/src/app/components/GradingResults.tsx:127`.
2. [Fact Checker] Current result UI imports `Card`, `Badge`, `Tabs`, `RadialScoreDisplay`, `EssayAnnotationView`, `ScoreDeltaCard` - verified at `apps/web/src/app/components/GradingResults.tsx:1-10`.
3. [Fact Checker] Existing annotation Popover opens from left essay spans - verified at `apps/web/src/app/components/essay-annotation-view.tsx:71-81`.
4. [Fact Checker] Existing unmatched-error helper exists - verified at `apps/web/src/app/components/essay-annotation-view.tsx:13`.
5. [Fact Checker] `selectedQuestion`, `revisionEssayContent`, and `previousGradingResult` are read by results route - verified at `apps/web/src/routes/_app/results.tsx:15-17`.
6. [Fact Checker] `WritingQuestion` has `task`, `type`, `title`, `prompt` - verified at `apps/web/src/app/components/writing-questions.ts:5-10`.
7. [Fact Checker] `GradingResponse` includes `essay`, and `GradingResult` strips it - verified at `packages/contracts/src/grading-contracts.ts:55-61` and `apps/web/src/app/app-flow-store.ts:44-45`.
8. [Fact Checker] `/submit/custom` exists and passes `selectedQuestion={null}` - verified at `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:122-143`.
9. [Fact Checker] `SubmissionDetailView` reuses `GradingResults` and passes `essayContent` - verified at `apps/web/src/app/components/submission-detail-view.tsx:37-41`.
10. [Fact Checker] Full Test currently reuses `GradingResults` without `essayContent` or `question` - verified at `apps/web/src/app/components/full-test-results.tsx:16-17`.
11. [Contract Verifier] `GradingResults` has 3 callers: results route, submission detail, full-test result panel - verified by `rg "<GradingResults|GradingResults\(" apps/web/src`.
12. [Contract Verifier] `EssayAnnotationView` has 1 caller and `getUnmatchedErrors` has 1 caller - verified by `rg "EssayAnnotationView|getUnmatchedErrors" apps/web/src`.
13. [Fact Checker] web typecheck/build scripts exist - verified at `apps/web/package.json:10-12`.
14. [Fact Checker] `ck plan validate --strict` reports 0 errors and 0 warnings for this plan.

#### Confirmed Decisions
- Keep approved section grid and right-error-to-left-annotation click behavior.
- Preserve Full Test compile compatibility, but do not add Full Test essay annotations in this plan.
- Capture `resultQuestionSummary` from the grading response so custom submissions are not second-class.
- Use a per-component annotation id prefix (`useId` or equivalent) to avoid duplicate DOM ids if multiple `GradingResults` instances render.

#### Action Items
- [x] Update Phase 1 to add `resultQuestionSummary` to the store boundary.
- [x] Update Phase 1 to use a shared `QuestionSummary` export instead of an isolated duplicate type.
- [x] Update Phase 2 to include annotation id prefixing and optional section behavior for reusable consumers.

#### Impact on Phases
- Phase 1: add `app-flow-store.ts` changes for `resultQuestionSummary`; derive it from `state.selectedQuestion ?? result.essay`.
- Phase 2: use prefixed annotation ids in scroll targets; render the full 5-section grid only when question/essay content exists.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-data-and-component-boundaries.md`, `phase-02-section-grid-layout-and-error-navigation.md`, `phase-03-verification-and-docs.md`.
- Decision deltas checked: 3 (`resultQuestionSummary`, annotation id prefix, optional reusable sections).
- Reconciled stale references: 4.
- Unresolved contradictions: 0.

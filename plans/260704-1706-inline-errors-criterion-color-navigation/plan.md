---
title: "Inline Errors Criterion Color Navigation"
description: "Add criterion-aware inline error data and a color-coded four-criterion navigator across normal results, saved submissions, and Full Test results."
status: completed
priority: P2
branch: "develop"
tags: [feature, frontend, backend, contracts, grading, full-test]
blockedBy: []
blocks: [260628-1940-grading-results-section-grid-redesign]
created: "2026-07-04T10:07:08.349Z"
createdBy: "ck:plan"
source: skill
---

# Inline Errors Criterion Color Navigation

## Overview

Turn the approved brainstorm report into a TDD implementation plan. Each inline error example gets a real IELTS criterion from the AI response and shared contract, then the results UI replaces the current inline error panel with a four-criterion color navigator. Scope includes normal `/results`, saved submission detail, and Full Test result panels.

Brainstorm source: [brainstorm report](../reports/brainstorm-260704-1653-inline-errors-criterion-color-navigation-report.md).

## Scope Challenge

- Existing code: `GradingResults`, `EssayAnnotationView`, matched-only inline item filtering, results grid, saved submission replay, and Full Test result routing already exist.
- Minimum changes: add `criterion` to error examples, preserve it through prompt/validation/persistence, pass Full Test essay content into `GradingResults`, and render criterion colors consistently.
- Complexity: touches shared contract, API prompt/persistence/tests, web annotation model/UI/i18n/tests, and Full Test state. Scope is justified because the user explicitly approved Full Test and schema-source criterion data.
- Selected mode: HOLD scope with `--tdd`; no extra delight features, no scoring changes.

## Architecture

```text
AI grading JSON
  errors[].examples[].criterion
    -> packages/contracts grading schema
    -> GradingService validation
    -> alignGrammarErrorsToEssay preserves example metadata
    -> grading_results persistence
    -> Submission detail replay
    -> GradingResults annotation model
    -> Criterion navigator + essay highlight colors
```

Criterion values:

```ts
type InlineErrorCriterion =
  | "taskResponse"
  | "coherenceCohesion"
  | "lexicalResource"
  | "grammaticalRange";
```

UI color mapping stays semantic and centralized. Color never carries meaning alone; visible label/badge stays present for accessibility.

## Cross-Plan Dependencies

| Relationship | Plan | Status | Handling |
| --- | --- | --- | --- |
| Blocks | `260628-1940-grading-results-section-grid-redesign` | in-progress overall; phase 3 pending | That plan's final verification should run after this navigator replaces the inline error panel it introduced. |
| Related | `260702-1526-inline-errors-match-only-essay` | completed | Preserve matched-only display contract. |
| Related | `260629-1609-inline-error-quote-match-fix` | stale pending, implemented in code | Preserve strict quote alignment; do not loosen matching. |
| Related | `260701-1400-enrich-grading-response-paragraph-feedback-subcriteria` | completed | Reuse additive contract/prompt pattern and `node:test` coverage style. |
| Related | `260702-1025-enrich-grading-vocabulary-rewrite-feedback` | completed | Preserve optional result enrichments and Full Test result caller compatibility. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contract And Prompt Schema](./phase-01-contract-and-prompt-schema.md) | Completed |
| 2 | [Backend Persistence And Replay](./phase-02-backend-persistence-and-replay.md) | Completed |
| 3 | [Criterion Navigator UI](./phase-03-criterion-navigator-ui.md) | Completed |
| 4 | [Full Test Essay Content Plumbing](./phase-04-full-test-essay-content-plumbing.md) | Completed |
| 5 | [Validation And Docs](./phase-05-validation-and-docs.md) | Completed |

## Dependencies

- Shared contract boundary: `packages/contracts/src/grading-contracts.ts`.
- Prompt and grading validation: `apps/api/src/grading/grading-prompt-builder.ts`, `apps/api/src/grading/grading.service.ts`.
- Persistence/replay: `apps/api/src/submissions/submissions.service.ts`.
- Web result UI: `apps/web/src/app/components/GradingResults.tsx`, `essay-annotation-view.tsx`, `grading-results-inline-errors-section.tsx`, `grading-results-inline-error-items.ts`.
- Full Test state/results: `apps/web/src/app/app-flow-store.ts`, `apps/web/src/app/components/full-test-session.tsx`, `apps/web/src/app/components/full-test-results.tsx`, `apps/web/src/app/use-grading-submission.ts`.
- Verification: `apps/api/src/grading/grading.service.spec.ts`, `apps/api/src/grading/grading-result-persistence.spec.ts`, `apps/web/test/grading-results-inline-error-items.test.ts`, web/API typecheck.

## Acceptance Criteria

- [x] New grading responses require every inline error example to include a valid criterion.
- [x] Quote alignment keeps `criterion` when it normalizes/preserves matched examples.
- [x] Persisted grading results and saved submission detail replay criterion-aware errors.
- [x] Results UI shows four criterion controls in the current inline error panel position.
- [x] Each criterion has stable label, count, and color; zero-count criteria render a disabled/empty state.
- [x] Clicking a matched error scrolls to essay text and highlights it with the same criterion color.
- [x] Full Test Task 1 and Task 2 result panels pass essay content to `GradingResults`, so inline annotations show there too.
- [x] Existing old results without criterion degrade safely without crashing.
- [x] Matched legacy errors without criterion render under a neutral `Uncategorized` bucket only when such items exist.
- [x] Focused tests plus `pnpm run typecheck` pass.

## Out Of Scope

- Changing score calculation or band calibration.
- Loosening quote matching or showing unmatched inline errors.
- Redesigning paragraph feedback, vocabulary enhancements, or rewrite sections.
- Adding durable full-test history beyond current browser-persisted demo state.
- Persisting in-progress Full Test essay drafts before grading.
- Adding new external libraries.

## Handoff

Recommended implementation command after review:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260704-1706-inline-errors-criterion-color-navigation/plan.md --tdd
```

## Validation Log

### Session 1 - 2026-07-04
**Trigger:** `/ck:plan validate plans/260704-1706-inline-errors-criterion-color-navigation/plan.md`
**Questions asked:** 4

#### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 82
- **Verified:** 82 | **Failed:** 0 | **Unverified:** 0
- **Notes:** One stale cross-plan status phrase was found during validation and corrected from `pending phase 3` to `in-progress overall; phase 3 pending`.

#### Representative Checks
1. [Fact Checker] `packages/contracts/src/grading-contracts.ts` exists; current `grammarErrorExampleSchema` has `text`, `correction`, and `explanation`, so Phase 1 must add `criterion`.
2. [Fact Checker] `packages/contracts/src/submission-history-contracts.ts` uses `gradingResponseSchema.omit({ essay: true })` for saved detail replay.
3. [Fact Checker] `alignGrammarErrorsToEssay()` currently spreads each example and overwrites only `text`, so preserving new metadata is the natural path.
4. [Flow Tracer] `GradingService.gradeEssay()` validates AI JSON with `gradingResponseSchema.omit({ essay: true })`, aligns errors, then persists `gradingResult.errors`.
5. [Flow Tracer] `SubmissionsService.findOne()` returns `grading.errors` from `grading_results` without an error-field mapper.
6. [Contract Verifier] `GradingResults` has three app callers: normal results route, saved submission detail, and Full Test result panel.
7. [Fact Checker] `EssayAnnotationItem` currently lacks `criterion`; `InlineErrorsSection` currently groups by free-form `category`.
8. [Fact Checker] `getMatchedInlineErrorItems()` is the matched-only helper boundary and filters `annotationModel.items` to `item.matched`.
9. [Flow Tracer] Full Test `setFullTestResult()` strips `essay` through `toDisplayGradingResult()`, and `FullTestResults` calls `GradingResults` without `essayContent` or `question`.
10. [Scope Auditor] Full Test essay text is currently component-local state in `FullTestSession`, so this plan should store essay content only after grading, not in-progress drafts.
11. [Contract Verifier] Package scripts named by the plan exist: `@writebuddy/api test:grading`, `@writebuddy/api typecheck`, `@writebuddy/web typecheck`, `@writebuddy/contracts build`, and root `typecheck`.
12. [Fact Checker] `260628-1940-grading-results-section-grid-redesign` is `in-progress` overall with phase 3 pending according to `ck plan status`.

#### Questions & Answers

1. **[Architecture]** For `errors[].examples[].criterion`, should implementation keep new AI output strict while tolerating old saved rows only at replay/UI boundaries?
   - Options: Strict new AI schema + legacy replay/UI fallback (Recommended) | Make criterion optional globally | API normalizes missing legacy criteria
   - **Answer:** Strict new AI schema + legacy replay/UI fallback.
   - **Rationale:** Keeps the model contract strong while preserving old saved submissions.

2. **[Scope]** When a matched legacy inline error has no criterion, how should the criterion navigator show it?
   - Options: Add neutral `Uncategorized` bucket only when needed (Recommended) | Hide them | Fold into `grammaticalRange`
   - **Answer:** Add neutral `Uncategorized` bucket only when needed.
   - **Rationale:** Preserves matched legacy feedback without mislabeling it as grammar.

3. **[Risk]** Should Full Test store essay text in localStorage after grading so `/full-test/results` can restore annotated panels after reload?
   - Options: Store after grading only (Recommended) | Do not persist essay text | Persist drafts too
   - **Answer:** Store after grading only.
   - **Rationale:** Enables reloadable result annotations without expanding scope into draft persistence.

4. **[Accuracy]** Should the cross-plan dependency row be updated from `pending phase 3` to the verified dependency status?
   - Options: Update row to `in-progress overall; phase 3 pending` (Recommended) | Leave as-is
   - **Answer:** Update row to `in-progress overall; phase 3 pending`.
   - **Rationale:** Keeps dependency tracking aligned with `ck plan status`.

#### Confirmed Decisions
- New AI output schema stays strict: every new inline error example must include a valid `criterion`.
- Legacy saved rows are tolerated explicitly at replay/UI boundaries; do not make the new contract optional globally.
- Matched legacy missing-criterion examples render in a neutral `Uncategorized` bucket only when present.
- Full Test stores essay text in localStorage only after grading result creation; do not persist live drafts in this plan.
- Cross-plan dependency status now reflects the grid redesign plan's current in-progress state.

#### Action Items
- [x] Update cross-plan dependency status wording in `plan.md`.
- [x] Propagate strict-schema/legacy-fallback decision to Phases 1 and 2.
- [x] Propagate conditional `Uncategorized` bucket decision to Phase 3.
- [x] Propagate after-grading-only Full Test storage decision to Phase 4.

#### Impact on Phases
- Phase 1: keep `criterion` required for new AI grading output; do not widen `grammarErrorExampleSchema` globally for legacy rows.
- Phase 2: preserve metadata through alignment/persistence and handle legacy missing criteria only at a replay/UI boundary if needed.
- Phase 3: keep four canonical criterion controls, plus a neutral `Uncategorized` bucket only when matched legacy items without criterion exist.
- Phase 4: persist `task1EssayContent`/`task2EssayContent` from returned grading results only after grading; do not persist in-progress Full Test drafts.
- Phase 5: docs impact should mention the localStorage caveat only if the behavior ships.

#### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-contract-and-prompt-schema.md`, `phase-02-backend-persistence-and-replay.md`, `phase-03-criterion-navigator-ui.md`, `phase-04-full-test-essay-content-plumbing.md`, `phase-05-validation-and-docs.md`.
- Decision deltas checked: 4 (`criterion` strictness, legacy `Uncategorized` bucket, Full Test result-time essay storage, cross-plan dependency status).
- Reconciled stale references: 6.
- Historical terms intentionally retained: rejected option labels and the corrected old dependency phrase inside this validation log.
- Unresolved contradictions: 0.

## Open Questions

None.

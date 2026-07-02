---
title: "Inline Errors: Show Essay-Matched Items Only"
description: "Only show inline error cards that can be matched to the submitted essay, so the UI never presents a confusing not-found state as feedback."
status: completed
priority: P1
branch: "develop"
tags: [bugfix, frontend, ui]
blockedBy: []
blocks: []
created: "2026-07-02T08:26:44.681Z"
createdBy: "ck:plan"
source: skill
---

# Inline Errors: Show Essay-Matched Items Only

## Overview

Inline errors should be actionable annotations inside the essay. Current UI can still render unmatched fallback cards with the badge `Không tìm thấy trong bài` when `GradingResults` lacks `essayContent` or when an example fails alignment. That state is technically honest but product-confusing: if the error is not in the essay, it should not appear in the inline error panel.

Plan scope: frontend-only display contract. Do not change grading schemas. Do not loosen quote matching. Keep API-side filtering from the previous quote-alignment work intact.

## Current Findings

- `apps/web/src/app/components/GradingResults.tsx:43` creates an annotation model only when `essayContent` exists.
- `apps/web/src/app/components/GradingResults.tsx:47` falls back to synthetic `matched: false` inline items from `result.errors` when no annotation model exists.
- `apps/web/src/app/components/grading-results-inline-errors-section.tsx:68` renders `grading.notFoundInEssay` for unmatched items.
- `apps/web/src/app/components/essay-annotation-view.tsx:63` already uses `findEssayQuoteMatches` to mark matchable examples.
- `apps/api/src/grading/grading.service.ts:166` already aligns API errors with the submitted essay before persistence.
- `packages/contracts/src/grading-error-quote-alignment.ts:171` already filters non-alignable grammar examples.

## Decision

Inline error panel displays matched essay annotations only. If there is no essay content, no annotation model, or zero matched examples, hide the panel instead of showing unmatched cards. The detailed scoring sections can still present general feedback, paragraph feedback, and rewrites.

## Cross-Plan Dependencies

| Relationship | Plan | Status | Notes |
| --- | --- | --- | --- |
| Related, not blocking | `plans/260629-1609-inline-error-quote-match-fix` | pending in plan file, implemented in code | Prior plan introduced shared quote matching and API filtering. This plan depends on current source behavior, not that stale plan status. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Confirm Display Contract](./phase-01-confirm-display-contract.md) | Completed |
| 2 | [Implement Matched-Only Inline List](./phase-02-implement-matched-only-inline-list.md) | Completed |
| 3 | [Verify UI Regression](./phase-03-verify-ui-regression.md) | Completed |

## Dependencies

- React result UI components in `apps/web/src/app/components/`.
- Existing quote matcher from `@writebuddy/contracts`.
- Existing API alignment behavior stays unchanged.

## Acceptance Criteria

- Inline Errors panel only receives and renders `EssayAnnotationItem` entries with `matched: true`.
- UI never displays `Không tìm thấy trong bài` / `Not found in essay` inside grading results.
- If essay content is unavailable, the inline error panel is hidden rather than showing unmatched fallback items.
- Annotated essay highlights and click-to-scroll still work for matched examples.
- Focused tests or build/typecheck cover the behavior.

## Handoff

Validation uses the recommended answers below and the whole-plan consistency sweep has zero unresolved contradictions. Recommended implementation command:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260702-1526-inline-errors-match-only-essay/plan.md
```

## Open Questions

None.

## Completion Log

### Session 2 — 2026-07-02

- Implemented frontend-only matched inline item selection in `apps/web/src/app/components/GradingResults.tsx`.
- Added `getMatchedInlineErrorItems` helper and focused Node test coverage for no annotation model, unmatched filtering, and annotation ID preservation.
- Updated English and Vietnamese no-match copy so it no longer points users to hidden side error cards.
- Verified with:
  - `node --import tsx --test apps/web/test/grading-results-inline-error-items.test.ts`
  - `pnpm --filter @writebuddy/web typecheck`
  - `pnpm run typecheck`
- Final tester and code reviewer reports passed; residual gap is no browser-level click-to-scroll test, accepted because this repo has no web component-test harness and the plan scoped verification to lightweight helper coverage plus typecheck.

## Validation Log

### Session 1 — 2026-07-02

**Trigger:** `/ck:plan validate plans/260702-1526-inline-errors-match-only-essay/plan.md`
**Questions asked:** 3 generated, 3 answered by user request to use recommended options.

#### Verification Results

- **Tier:** Standard
- **Claims checked:** 24
- **Verified:** 24 | **Failed:** 0 | **Unverified:** 0

#### Verification Evidence

1. [Fact Checker] `apps/web/src/app/components/GradingResults.tsx` — verified annotation model creation is gated by `essayContent`, and current fallback still creates synthetic unmatched items from `result.errors` at lines 43-58.
2. [Fact Checker] `apps/web/src/app/components/grading-results-inline-errors-section.tsx` — verified empty item arrays return `null`, while unmatched items render `grading.notFoundInEssay` and disabled styling at lines 24 and 68-85.
3. [Fact Checker] `apps/web/src/app/components/essay-annotation-view.tsx` — verified `createEssayAnnotationModel` uses `findEssayQuoteMatches`, sets `matched`, and reports matched/unmatched counts at lines 39-64 and 85-121.
4. [Fact Checker] `apps/api/src/grading/grading.service.ts` — verified API grading aligns persisted grammar errors to submitted essay content at line 166.
5. [Fact Checker] `packages/contracts/src/grading-error-quote-alignment.ts` — verified `findEssayQuoteMatches`, `alignEssayQuoteToText`, and `alignGrammarErrorsToEssay` exist at lines 133-179.
6. [Contract Verifier] `InlineErrorsSection` — verified the only production caller is `GradingResults`, which passes `items={inlineErrorItems}`.
7. [Contract Verifier] `GradingResults` consumers — verified normal results pass `essayContent` when present, saved submission detail passes `submission.essay.content`, and full-test result panels currently call `GradingResults` without essay content.
8. [Contract Verifier] Verification scripts — verified root scripts include Playwright E2E and `typecheck`; web package exposes `build`, `dev`, and `typecheck` only. No web `*.test.*` or `*.spec.*` files found under `apps/web/src`.
9. [Fact Checker] Prior quote-alignment behavior — verified API alignment regression tests cover quote drift, absent quotes, punctuation-only quotes, and filtering non-extractable inline examples in `apps/api/src/grading/grading.service.spec.ts`.

#### Failures

None.

#### Questions & Answers

1. **[Scope]** When `GradingResults` has no `essayContent` (for example full-test result panels today), how should the Inline Errors panel behave?
   - Options: Hide panel (Recommended) | Show unmatched badge | Add essay content first
   - **Answer:** Hide panel (Recommended).
   - **Rationale:** This controls whether the fix stays display-only or expands into full-test essay state plumbing.

2. **[Architecture]** Should implementation remove unmatched rendering from `InlineErrorsSection`, or keep it defensive after filtering in `GradingResults`?
   - Options: Filter only (Recommended) | Remove branch too | Keep all UI
   - **Answer:** Filter only (Recommended).
   - **Rationale:** This decides whether Phase 2 remains a narrow caller-data change or also deletes dead UI and i18n references.

3. **[Testing]** Given there is no web component test script, what verification should Phase 3 require?
   - Options: Typecheck plus helper test (Recommended) | Typecheck only | Add component harness
   - **Answer:** Typecheck plus helper test (Recommended).
   - **Rationale:** This sets the regression coverage level without adding unnecessary testing infrastructure.

#### Confirmed Decisions

- Existing plan decision verified against source: inline cards can be sourced from matched annotation items only; no backend/schema change is required by current code.
- No-essay-content behavior: hide the Inline Errors panel; do not wire full-test essay content in this fix.
- Cleanup boundary: filter matched items in `GradingResults`; keep `InlineErrorsSection` unmatched rendering defensive unless implementation finds a direct caller or simple test-backed cleanup.
- Verification boundary: use web typecheck and add a pure helper test only if it can be done without a new frontend component-test stack.

#### Action Items

- [x] Record recommended validation answers.
- [x] Propagate decisions into affected phase files.

#### Impact on Phases

- Phase 1: display contract finalized as hide panel when `essayContent` is missing; keep fix frontend-scoped.
- Phase 2: cleanup boundary finalized as caller filtering in `GradingResults`; keep `InlineErrorsSection` defensive for now.
- Phase 3: verification strategy finalized as web typecheck plus a pure helper test only if useful and lightweight.

#### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-confirm-display-contract.md`, `phase-02-implement-matched-only-inline-list.md`, `phase-03-verify-ui-regression.md`.
- Decision deltas checked: 3 recommended answers, validation-gated handoff, plan-level open questions, phase-level unresolved questions, caller-only cleanup boundary.
- Reconciled stale references: 9.
- Unresolved contradictions: 0.
- Remaining open questions: 0.

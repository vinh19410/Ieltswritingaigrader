---
title: "Enrich Grading Feedback Prompt (Approach B)"
description: "Update grading-prompt-builder.ts so the AI actually returns subCriteria + paragraphFeedback + quote-anchored strengths/weaknesses that the schema/frontend already support."
status: completed
priority: P2
branch: "develop"
tags: ["grading", "prompt"]
blockedBy: []
blocks: []
created: "2026-07-01T13:09:49.164Z"
createdBy: "ck:plan"
source: skill
---

# Enrich Grading Feedback Prompt (Approach B)

## Overview

Commit `ebf059f` added `subCriteria` and `paragraphFeedback` to the Zod schema
(`packages/contracts/src/grading-contracts.ts`) and the frontend
(`GradingSubCriteriaGrid`, `grading-paragraph-feedback-section.tsx`), but never
updated the actual LLM prompt. As a result these fields are always
`undefined` in real grading responses and feedback for the 4 IELTS criteria
(Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range &
Accuracy) stays thin — no essay quotes, no sub-scores, no paragraph rewrite.

This plan implements Approach B from
`plans/reports/brainstorm-260701-1400-enrich-grading-response-lexibot-style-report.md`:
update `apps/api/src/grading/grading-prompt-builder.ts` to instruct the model
to emit `subCriteria` (task-appropriate keys) and `paragraphFeedback`
(quote/comment/rewrite per paragraph), require essay quotes in every
strength/weakness, and remove the hard word caps that were making feedback
shallow.

`GRADING_MAX_COMPLETION_TOKENS` in `grading.service.ts` is already `8000`
(verified — no change needed there).

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Update Prompt Builder](./phase-01-update-prompt-builder.md) | Completed |
| 2 | [Update Tests and Fixtures](./phase-02-update-tests-and-fixtures.md) | Completed |

## Dependencies

None — schema and frontend enrichment already shipped in commit `ebf059f`.
This plan only touches the prompt and its tests.

## Acceptance Criteria

- Every strength/weakness item for the 4 criteria must contain a quoted
  phrase copied verbatim from the essay.
- Prompt requests `subCriteria` (task-appropriate keys, integers 0-10) for
  all 4 criteria.
- Prompt requests `paragraphFeedback` (quote/comment/rewrite) for detected
  essay paragraphs.
- Hard word caps (`description` ≤35 words, items ≤20 words) removed; item
  count wording changed from `exactly 2` to `at least 2` (no upper cap).
- `pnpm --filter @writebuddy/api test` passes with updated fixtures/assertions.
- No regression to conservative-scoring calibration rules or grammar-error
  quote-alignment behavior (untouched).

## Validation Log

### Session 1 (2026-07-01)

**Verification Results** (Fact Checker, Light tier — 2 phases):
- Claims checked: file paths/line refs for `grading-prompt-builder.ts`
  (lines 97-102, 111-155, 157-166), `grading-contracts.ts:43,74-79`,
  `grading.service.spec.ts:154-184,233-331`, `grading.service.ts:17`
  (`GRADING_MAX_COMPLETION_TOKENS = 8000`).
- Verified: all claims matched the actual file contents. Failed: 0.
  Unverified: 0.

**Decisions confirmed via interview (3 questions):**
1. **Item count limit** — Q: keep `exactly 2` strengths/weaknesses/
   suggestions per criterion, or loosen? A: **remove the limit entirely**
   (`at least 2`, no cap) rather than keeping `exactly 2` or widening to
   `2-3`. Propagated to phase-01 Requirements/Architecture/Implementation
   Steps and phase-02 (existing `exactly 2` assertions will break and must
   be updated).
2. **paragraphFeedback minimum count** — Q: require at least 2 entries per
   essay (per original brainstorm success criteria), or leave to the
   model's discretion? A: **leave to AI discretion** (no minimum-count
   instruction added) — accepted the risk that a real response could return
   0 entries if the model can't confidently detect paragraph boundaries.
   No plan file changes needed (already the drafted behavior).
3. **subCriteria score precision** — Q: integers 0-10, or decimals matching
   the main band's 0.5-step precision? A: **integers 0-10** — avoids false
   precision on sub-scores that have no official band descriptor. Propagated
   to phase-01 (was inconsistent: Requirements said integers, Implementation
   Step 2 still said "integer/decimal" — fixed during the sweep below).

### Whole-Plan Consistency Sweep

- Re-read `plan.md` and both phase files after propagating the 3 decisions.
- **Found and fixed:** phase-01 Implementation Step 2 still said "integer/
  decimal scores 0-10" after Requirements/Architecture had already been
  updated to "integers only" — corrected to "integer scores 0-10".
- **Found and fixed:** phase-02 did not account for the `exactly 2` →
  `at least 2` wording change breaking 3 existing test assertions
  (`grading.service.spec.ts:162-164`). Added an explicit "Breaking
  assertion" note to phase-02 Requirements naming the exact lines and the
  required replacement pattern.
- **Confirmed no stale terms:** searched both phase files for "exactly 2",
  "decimal", "2-3 items" — no remaining stale references after the two
  fixes above.
- Result: 0 unresolved contradictions.

**Recommendation:** Plan is ready for implementation (`/ck:cook`).

### Session 2 (2026-07-01)

**Implementation Results:**
- Updated `apps/api/src/grading/grading-prompt-builder.ts` to request
  `subCriteria` with task-specific keys, `paragraphFeedback` with schema-safe
  paragraph labels, quote-anchored strengths/weaknesses, and `at least 2`
  feedback items without hard word caps.
- Updated `apps/api/src/grading/grading.service.spec.ts` to assert the new
  prompt contract, task1/task2 sub-criteria branching, quote requirement, and
  paragraph label safety.
- Follow-up from review: aligned
  `apps/api/src/grading-evals/call-grading-model.ts` completion tokens to
  8000 and added `call-grading-model.test.ts`, because evals use the same
  enriched prompt as production grading.

**Verification Results:**
- `pnpm exec tsx --test src/grading/grading.service.spec.ts` from
  `apps/api/`: 21 passed.
- `pnpm exec tsx --test src/grading/grading-result-persistence.spec.ts` from
  `apps/api/`: 1 passed.
- `pnpm --filter @writebuddy/api test:grading`: 27 passed.
- `pnpm --filter @writebuddy/api test:grading-evals`: 16 passed.
- `pnpm --filter @writebuddy/api typecheck`: passed.
- `pnpm --filter @writebuddy/api build`: passed.
- `git diff --check`: passed.

**Review Results:**
- Tester: DONE, acceptance criteria verified.
- Debugger: DONE_WITH_CONCERNS, paragraph label/schema risk fixed; pre-existing
  `grading.service.ts` token value left untouched.
- Code reviewer: DONE_WITH_CONCERNS, eval token-cap concern fixed; only
  landing note is to include the new untracked eval test file.

Unresolved questions: None.

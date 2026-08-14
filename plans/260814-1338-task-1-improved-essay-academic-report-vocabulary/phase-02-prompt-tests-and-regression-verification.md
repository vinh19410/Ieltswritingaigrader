---
phase: 2
title: "Prompt tests and regression verification"
status: pending
priority: P1
effort: ""
dependencies: [1]
---

# Phase 2: Prompt tests and regression verification

## Overview

Verify Phase 1 introduced zero collateral change: Task 2 prompt regression assertions, full grading test suite, full api test suite, typecheck. Test-file additions only if gaps found; no production-code edits expected in this phase.

## Requirements

- Functional:
  - Task 2 prompts proven unchanged: full-string byte-identity gate from Phase 1 step 8 (strict equality of captured pre-change system/user prompts) plus marker strings present and new Task 1 guidance strings absent.
  - Task 1 prompts proven intact on hard rules: exactly 10 collocations, verbatim-in-paragraphs, IPA (real IPA, one slash pair, British preference), meaningVi under 12 words, upgradedBands, wordCount.
  - Existing repair-path prompt tests still pass. Phase 1 (step 5c) DOES touch collocation repair guidance for Task 1 only — Task 2 repair assertions ("copied character-for-character", "Shorten the Task 2 essay to at most 300 words") must remain green and byte-identical.
- Non-functional:
  - Broader suites green: `test:grading`, full api `test`, typecheck. No warnings introduced by the new prompt text length (system prompt grows only for Task 1 calls).

## Architecture

- No data-flow change. This phase exercises the existing builder through its test surface (`node:test` via tsx — `apps/api/package.json` scripts `test`/`test:grading`; NOT vitest).
- Verification ladder (narrowest first):
  1. Focused: `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts`
  2. Grading suite: `pnpm --filter @writebuddy/api test:grading` (builds contracts first)
  3. Full api suite: `pnpm --filter @writebuddy/api test`
  4. Typecheck: `pnpm --filter @writebuddy/api typecheck` and root `pnpm run typecheck`

## Related Code Files

- Modify (test additions only, if gaps found): `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts`
- Read-only verification targets: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`, `apps/api/src/grading/grading-rewrite.service.test.ts` (calls builder directly 9x incl. Task 1 prompt tests at :139/:205 and `doesNotMatch` guards at ~:128-160), `apps/api/src/grading/grading-generated-rewrite-response.test.ts` (calls builder directly 6x incl. Task 1 at :261-266), `packages/contracts/src/improved-essay-collocation-alignment.ts`
- Caller census (verified): production callers = `grading-rewrite-generation.ts:80` + eval surface `call-writing-framework-surface.ts:105`; direct test callers = `grading-rewrite-prompt-builder.test.ts`, `grading-rewrite.service.test.ts` (9), `grading-generated-rewrite-response.test.ts` (6). `grading-rewrite-generation.test.ts` has ZERO direct builder calls (references the builder only indirectly via `generateValidatedGradingRewrite`).
- No production file changes planned in this phase.

## Implementation Steps

1. Re-run focused prompt-builder test (ladder step 1); confirm all Phase 1 cases green.
2. Pre-flight coupling check: grep existing `doesNotMatch`/`match`/`includes` assertions against the new Task 1 marker strings in `grading-rewrite.service.test.ts` and `grading-generated-rewrite-response.test.ts`; confirm no pattern collision before running the suites.
3. Confirm the Task 2 byte-identity gate from Phase 1 step 8 is active and passing (captured pre-change prompts vs current output, strict equality); add any further marker assertions only if the diff review surfaces gaps.
4. Run grading suite (step 2 of ladder). Fix prompt-test regressions only; never edit production code here unless a genuine Task 2 leakage bug surfaced (would mean Phase 1 defect → fix under Phase 1 scope then re-verify).
5. Run full api suite + typecheck (steps 3-4).
6. Optional behavioral check (best-effort, non-blocking): if a working LLM API key is configured locally, run one small Task 1 rewrite eval (`pnpm --filter @writebuddy/api eval:writing-framework` or targeted fixture case) to sanity-check that Task 1 collocations shift toward comparison/report language. If no key/cost budget, record the skip in reports/ — prompt-string assertions remain the merge gate.
7. Record results (commands + pass/fail) in this plan dir `reports/`.

## Success Criteria

- [x] Focused prompt-builder tests pass
- [x] Task 2 prompt byte-identity confirmed by the full-string equality gate (Phase 1 step 8)
- [x] `pnpm --filter @writebuddy/api test:grading` green
- [x] `pnpm --filter @writebuddy/api test` green
- [x] `pnpm --filter @writebuddy/api typecheck` and root `pnpm run typecheck` green
- [x] No production-code changes in this phase (or any exception documented with cause)

## Risk Assessment

- Risk: hidden coupling — direct test callers of the builder exist in `grading-rewrite.service.test.ts` (9 calls, Task 1 prompt tests + `doesNotMatch` guards) and `grading-generated-rewrite-response.test.ts` (6 calls, Task 1 at :261-266); current greps show none of them assert the strings this plan replaces ("highly useful|Select exactly 10|Choose topic-specific" = 0 hits in tests). Likelihood low, impact low. Mitigation: pre-flight grep (step 2) + ladder step 2/3 surfaces any collision; adjust the asserting test to the new expected strings — prompt text is the product here, tests follow.
- Risk: same-file overlap with in-progress plan `plans/260728-1435-fix-rewrite-repair-word-over-max-conflict/` (edits repair blocks in the same file). If it merges after this plan, re-run ladder step 2 after its merge. The full-string Task 2 byte-identity gate (Phase 1 step 8) catches accidental Task 2 drift introduced during conflict resolution. Signal: merge conflict in `grading-rewrite-prompt-builder.ts` or failing repair tests post-merge.
- Rollback: revert Phase 1 commit; this phase adds only tests — no rollback of its own needed beyond dropping added assertions.

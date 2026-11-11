---
title: "Align GRADING_EVAL_MAX_COMPLETION_TOKENS with production 12000 budget"
description: "Raise offline grading evaluation max_completion_tokens from 8000 to 12000 to match production GradingService, enforce two-sided runtime and stamper-literal parity in unit tests, and document baseline re-stamping."
status: completed
priority: P2
effort: 0.5h
issue: 285
branch: vinh19410/eval-grading-align-grading_eval_max_completion_t
tags: [bugfix, api]
blockedBy: []
blocks: []
created: 2026-11-11
---

# Align GRADING_EVAL_MAX_COMPLETION_TOKENS with production 12000 budget

## Overview

Raise `GRADING_EVAL_MAX_COMPLETION_TOKENS` in `apps/api/src/grading-evals/call-grading-model.ts` from `8000` to `12000` so offline grading evaluations match production `GradingService` (`GRADING_MAX_COMPLETION_TOKENS = 12000`) on reasoning models (`gpt-6-luna`) with enriched Task 2 `logicAnalysis` and `sentenceCorrections` blocks. Export `GRADING_MAX_COMPLETION_TOKENS` from dependency-free `apps/api/src/grading/grading-openai-runtime.ts`, assert outbound `max_completion_tokens: 12000` on both `GradingService.gradeEssay` and `callGradingModel`, keep `GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000` as the sole plain integer literal match required by `stamp-writing-framework-baseline.ts`, and document fail-closed baseline/candidate re-stamping in `docs/deployment-guide.md`. This plan is handover-ready under `--advice`: every phase decomposes into atomic tasks with mechanical verification and carries its own literal Failure Protocol.

## Outcome / Constraints / Non-goals

- **Outcome**:
  - `GRADING_MAX_COMPLETION_TOKENS` (`12000`) is exported from `apps/api/src/grading/grading-openai-runtime.ts`, consumed by `apps/api/src/grading/grading.service.ts`, and verified on outbound `GradingService.gradeEssay` OpenAI calls in `apps/api/src/grading/grading-result-persistence.spec.ts` plus `apps/api/src/grading/grading-openai-runtime.test.ts`.
  - `GRADING_EVAL_MAX_COMPLETION_TOKENS` in `apps/api/src/grading-evals/call-grading-model.ts` equals the plain integer literal `12000`, sending `max_completion_tokens: 12000` to OpenAI and hashing `maxCompletionTokens: 12000` into `generationConfigHash`.
  - Unit tests in `apps/api/src/grading-evals/call-grading-model.test.ts` enforce runtime constant parity (`GRADING_EVAL_MAX_COMPLETION_TOKENS === GRADING_MAX_COMPLETION_TOKENS === 12000`), outbound request/config-hash propagation, single-occurrence non-shadowed source-literal parseability under `stamp-writing-framework-baseline.ts`'s regex (`/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=\s*(\d+)/u`), and regex presence in `stamp-writing-framework-baseline.ts`.
  - `docs/deployment-guide.md` documents that changing `GRADING_EVAL_MAX_COMPLETION_TOKENS` invalidates prior baseline and candidate `.jsonl` artifacts (`generationConfigHash`, `sourceMaxCompletionTokens`, `baselineArtifactHash`, and self-baseline commit/tree rejection in `writing-framework-run-identity.ts`), requiring `12000` on `origin/develop`, a fresh `baseline:writing-framework` run, and a fresh candidate `eval:writing-framework` run on a subsequent candidate commit/tree.
- **Constraints**:
  - `GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000` in `apps/api/src/grading-evals/call-grading-model.ts` MUST remain a plain base-10 integer literal (no imported identifier, no `12_000` separator, no arithmetic expression, and no `GRADING_EVAL_MAX_COMPLETION_TOKENS =` substring in comments above it) because `apps/api/src/grading-evals/stamp-writing-framework-baseline.ts:161` parses the first match of `/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=\s*(\d+)/u` from `git show <commit>:apps/api/src/grading-evals/call-grading-model.ts`.
  - Do not import `@Injectable()` `GradingService` into `grading-evals` tests, and do not use `import.meta.*` inside `apps/api/src/` (`apps/api/tsconfig.json:3` compiles with `"module": "commonjs"`). Share `GRADING_MAX_COMPLETION_TOKENS` via `apps/api/src/grading/grading-openai-runtime.ts` (matching `apps/api/src/grading-evals/run-grading-eval.test.ts:6`).
  - Never commit `.env*`, secrets, or `.jsonl` eval output artifacts (`apps/api/src/grading-evals/output/` is gitignored at `.gitignore:73` and verified via `git status --short --ignored apps/api/src/grading-evals/output/`; no `OPENAI_API_KEY` is present in this CI/agent environment).
- **Non-goals**:
  - Do not change non-grading token budgets (`apps/api/src/grading-evals/call-writing-framework-surface.ts:21` `MAX_GENERATION_TOKENS = 8000`, `apps/api/src/writing-questions/sample-essay-framework.service.ts:36` `MAX_COMPLETION_TOKENS = 8000`, `apps/api/src/grading/file-extraction.service.ts:17` `OPENAI_EXTRACTION_MAX_COMPLETION_TOKENS = 8000`).
  - Do not modify `stamp-writing-framework-baseline.ts` provenance schema/regex, `apps/api/src/grading-evals/fixtures/README.md` (which contains no `8000` reference, locked at Checkpoint 1), or synthetic hermetic test stand-ins (`stamp-writing-framework-baseline.test.ts:22,113`, `writing-framework-metrics.test.ts:14`).
  - Do not change production `GRADING_MAX_COMPLETION_TOKENS` away from `12000`.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Align `GRADING_EVAL_MAX_COMPLETION_TOKENS` to `12000` with two-sided TDD parity and stamper-literal guards | P1 |
| 2 | Document fail-closed baseline/candidate re-stamping in `docs/deployment-guide.md` and pass `pnpm run test:ci` | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: TDD token alignment and drift/stamper guards](./phase-01-start.md) | Completed |
| 2 | [Phase 2: Baseline re-stamp docs and workspace verification](./phase-02-docs-and-verification.md) | Completed |

## Success Criteria

- [x] `GRADING_MAX_COMPLETION_TOKENS === 12000` is exported from `apps/api/src/grading/grading-openai-runtime.ts`, imported by `apps/api/src/grading/grading.service.ts`, and asserted on outbound `GradingService.gradeEssay` requests in `grading-result-persistence.spec.ts`.
- [x] `GRADING_EVAL_MAX_COMPLETION_TOKENS === 12000` is declared as the sole plain integer literal match in `apps/api/src/grading-evals/call-grading-model.ts`.
- [x] `call-grading-model.test.ts` verifies `12000` parity with `GRADING_MAX_COMPLETION_TOKENS`, single-match stamper regex literal extraction on `call-grading-model.ts` plus regex coupling to `stamp-writing-framework-baseline.ts`, outbound `max_completion_tokens: 12000`, and `generationConfigHash` with `maxCompletionTokens: 12000`.
- [x] `docs/deployment-guide.md` notes baseline/candidate `.jsonl` invalidation, post-merge `baseline:writing-framework` + candidate `eval:writing-framework` re-stamping, and the plain-integer literal requirement.
- [x] `pnpm run test:ci` exits 0 (`pnpm test`, `pnpm run test:deploy-workflow`, `pnpm run check`) and `git status --short --ignored apps/api/src/grading-evals/output/` prints nothing.

## Red Team Review

### Session — 2026-11-11
**Findings:** 8 deduplicated (8 accepted, 0 rejected; `fixtures/README.md` sub-suggestion scoped out per Checkpoint 1 Advisor Scope Lock because `fixtures/README.md` contains zero `8000` references)
**Severity breakdown:** 2 Critical, 3 High, 3 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Narrow `requests` from `unknown[]` to `Array<Record<string, unknown>>` in `call-grading-model.test.ts` and run `typecheck` in Phase 1 | Critical | Accept | Phase 1 (Tasks 1.2, 1.3) |
| 2 | Guard unanchored stamper regex against comment shadowing (`matchAll` count === 1, horizontal whitespace regex, verbatim comment, stamper regex coupling check) | Critical | Accept | Phase 1 (Tasks 1.2, 1.3) |
| 3 | Assert outbound `max_completion_tokens: GRADING_MAX_COMPLETION_TOKENS` on `GradingService.gradeEssay` in `grading-result-persistence.spec.ts` | High | Accept | Phase 1 (Task 1.1) |
| 4 | Add mechanical doc content verification to Task 2.1 and document full post-merge baseline + distinct-commit candidate re-run requirement | High | Accept | Phase 2 (Task 2.1), `plan.md` |
| 5 | Forbid `import.meta.*` (`"module": "commonjs"`) and use CJS `__dirname` with `src/` fallback when reading source files in `call-grading-model.test.ts` | High | Accept | Phase 1 (Task 1.2), `plan.md` |
| 6 | Check gitignored `apps/api/src/grading-evals/output/` via `git status --short --ignored` instead of plain `git status --short` | Medium | Accept | Phase 2 (Task 2.2), `plan.md` |
| 7 | Require exact `node:test` pass/fail counts on TDD red step, prepend `@writebuddy/contracts build`, and bind every verification check to an explicit Task ID | Medium | Accept | Phase 1 (Tasks 1.2, 1.3), Phase 2 (Task 2.2) |
| 8 | Make Phase 2 CLI `--dry-run` checks hermetic against ambient `.env` blank variables via direct `tsx` invocation | Medium | Accept | Phase 2 (Task 2.2) |

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-docs-and-verification.md`
- Decision deltas checked: 8
- Reconciled stale references: 8
- Unresolved contradictions: 0

## Validation Log

### Session 1 — 2026-11-11
- **Mode:** Autonomous (`ak-vibe --ship --beta --advice`, confidence 99% — all claims verified directly against codebase and Issue #285)
- **Questions asked:** 0 (no unresolved product/scope ambiguities)

### Verification Results
- **Tier:** Light + Contract Verifier (2 phases)
- **Claims checked:** 16
- **Verified:** 16 | **Failed:** 0 | **Unverified:** 0
- **Evidence:** All 4 red-team Fact Checker deltas (`grading-result-persistence.spec.ts:89-100,739-759`, `call-grading-model.test.ts:37,74-76`, `writing-framework-run-identity.ts:179-191,220-232`, `.gitignore:73`) reconciled across `plan.md`, `phase-01-start.md`, and `phase-02-docs-and-verification.md`.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-docs-and-verification.md`
- Decision deltas checked: 8
- Reconciled stale references: 0 remaining
- Unresolved contradictions: 0

<!-- slug: align-grading-eval-max-completion-tokens -->

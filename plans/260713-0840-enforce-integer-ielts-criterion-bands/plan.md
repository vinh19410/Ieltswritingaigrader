---
title: "Enforce Integer IELTS Criterion Bands"
description: "Enforce integer-only generated criterion bands while deriving half-band overall scores and preserving legacy replay."
status: completed
priority: P1
effort: 2d
issue: 23
branch: codex/feat/issue-23-integer-criterion-bands
tags: [feature, backend, api, contracts, grading, critical]
blockedBy: []
blocks: []
created: 2026-07-13
---

# Enforce Integer IELTS Criterion Bands

## Overview

Implement issue [#23](https://github.com/vinh19410/Ieltswritingaigrader/issues/23) without changing approved parent [#22](https://github.com/vinh19410/Ieltswritingaigrader/issues/22): newly generated original and upgraded criterion bands must be integers `4..9`; backend code derives overall bands from the four criteria and rounds to nearest `0.5`; legacy `.5` criterion records remain readable and unchanged.

## Scope Challenge

- Existing code: shared Zod grading contracts, original grading prompt/service, rewrite prompt/parser/score helper, persistence replay, and eval harness already exist.
- Minimum change: split generated-output validation from legacy/public replay validation; reuse one deterministic overall calculator; update prompts, focused tests, and eval output validation/metrics.
- Complexity: four sequential phases, no new dependency, no UI/navigation/four-paragraph work.
- Selected scope: HOLD. Issue #23 and parent #22 are source of truth.

## Phases

| Phase | Name | Status |
|---|---|---|
| 1 | [Baseline and Scoring Contracts](./phase-01-start.md) | Completed |
| 2 | [Original Grading Derivation](./phase-02-original-grading-derivation.md) | Completed |
| 3 | [Improved Essay Score Derivation](./phase-03-improved-essay-score-derivation.md) | Completed |
| 4 | [Eval Validation and Release Evidence](./phase-04-eval-validation-and-release-evidence.md) | Completed |

## Dependencies

- Issue #25 depends on the generated rewrite-score contract established here. After the reviewed PR is ready, publish head branch, latest commit SHA, base branch, and PR URL so #25 can rebase/build on it without waiting for merge.
- Existing completed calibration and rewrite-score plans provide history only; this plan does not reopen their accepted product decisions.

## Acceptance Criteria

- [x] Newly generated original and upgraded criterion bands are integers `4..9`.
- [x] Original and upgraded overall bands are derived from four criteria and rounded to nearest `0.5`.
- [x] Model-provided overall arithmetic is not trusted.
- [x] Legacy `.5` criterion records replay unchanged.
- [x] Grading and rewrite prompts no longer request individual half-bands.
- [x] Focused grading/rewrite/eval tests, typecheck, and build pass.
- [x] Grading eval completes; calibration impact and remaining teacher/product release gate are documented.

## Completion Evidence

- Grading tests: 65/65 passed.
- Eval tests: 19/19 passed.
- API/root typecheck and root build/check: passed.
- Private eval: 30 requests, 29 successes, 1 schema failure, Overall MAE 0.72, Within 0.5 at 51.7%.
- Local code review: spec compliance pass; no Critical or Important code findings.
- Docs impact: major; architecture, codebase summary, and changelog updated.
- Release caveat: teacher/product review still required because calibration regressed.

## Verified Baseline

- `pnpm --filter @writebuddy/api test:grading`: 59 passed.
- `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api test:grading-evals`: 16 passed.
- `pnpm --filter @writebuddy/contracts typecheck`: passed.
- Initial parallel eval-test attempt raced the contracts build and failed module resolution; sequential build then eval tests passed. Keep commands ordered.

## Out of Scope

- Legacy data migration or retrospective criterion rounding.
- Revision navigation/form prefill, Full Test revision, four-paragraph rewrite structure, UI redesign.
- New dependencies or production rollout approval.

## Red Team Review

### Findings

| Severity | Disposition | Evidence | Finding | Plan action |
|---|---|---|---|---|
| High | Accept | `apps/api/src/grading/grading-rewrite-score-metadata.ts:46` | Current `Math.max` can turn a fresh integer upgraded score into `.5` when a legacy original floor is `.5`. | Phase 3 now requires `Math.ceil` only for the temporary legacy floor comparison; stored legacy and generated model values are never rounded in place. |
| High | Accept | `packages/contracts/src/grading-contracts.ts:131`, `apps/api/src/grading/grading-generated-rewrite-response.ts:40` | Tightening the public rewrite schema would break legacy cache replay because the fresh parser and replay contract currently share it. | Phase 1/3 keep public/cache schema legacy-compatible and add generated-only integer schemas. |
| High | Accept | `packages/contracts/src/submission-history-contracts.ts:44`, `apps/api/src/grading/grading.service.ts:151` | Original AI output and saved replay currently share the public grading schema; changing it directly would reject legacy history. | Phase 1/2 explicitly split generated validation from public replay validation. |
| Medium | Accept | `apps/api/src/grading-evals/grading-eval-contracts.ts:14`, `apps/api/src/grading-evals/grading-eval-contracts.ts:38` | Eval target labels and generated outputs share one half-band contract, so changing it globally would silently rewrite the meaning of historical teacher targets. | Phase 4 keeps target/reference half-bands and tightens only generated output. |
| Medium | Accept | `apps/api/src/grading-evals/grading-eval-metrics.ts:100`, `apps/api/src/grading/grading.service.ts:177` | Both eval and production currently trust model overall, so fixing only persistence leaves calibration evidence inconsistent. | Phase 2/4 normalize derived overall through one shared calculator before persistence and metrics. |
| Medium | Reject | `apps/api/src/grading/grading.service.ts:59` | Stricter validation may increase orphan essay rows because essay insert occurs before model validation. | Real pre-existing failure mode, but outside approved issue #23 scope. Track schema-failure rate in eval; do not broaden persistence workflow here. |

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, all four `phase-*.md` files.
- Decision deltas checked: generated/public schema split; backend-derived overall; legacy target preservation; temporary ceil floor; issue #25 dependency coordinates.
- Reconciled stale references: 2 (`submission-history-contracts.ts:44`; Phase 3 legacy-floor policy).
- Unresolved contradictions: 0.

## Validation Log

### Verification Results

- Tier: Standard (4 phases; Fact Checker + Contract Verifier).
- Claims checked: 40.
- Verified: 40 | Failed: 0 | Unverified: 0 after citation correction.
- Verified consumers: grading service, rewrite parser/service/cache metadata, submission replay schema/service, eval call/contracts/metrics/report, focused tests and package scripts.
- Questions asked: 0. Issue #23 and approved parent #22 already resolve output, acceptance, scope, constraints, legacy behavior, dependency order, and release caveat.

### Confirmed Decisions

1. Generated original and rewrite criterion schemas are integer-only; public/replay schemas remain half-band compatible.
2. Original and upgraded overall are backend-derived after final criterion normalization; model overall is ignored.
3. A legacy `.5` original floor is ceiled only for fresh upgraded-score comparison; stored legacy values remain unchanged.
4. Eval teacher/reference targets may remain `.5`; generated output must be integer and metrics use derived overall.
5. Release still needs calibration review and teacher/product approval; green local gates alone do not authorize rollout.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, all four `phase-*.md` files.
- Decision deltas checked: 5.
- Reconciled stale references: 0 after red-team edits.
- Unresolved contradictions: 0.
- Recommendation: ready for implementation via `/ak:cook --tdd --auto`.

## Open Questions

None.

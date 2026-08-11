---
title: "Task 1 grading: teacher-sample alignment (issue #110)"
description: "Add COMPARISON_STRUCTURE taxonomy, enrich Task 1 prompt guidance, wire paragraphFeedback into web, gated model verify + calibration."
status: completed
priority: P2
effort: 6h
branch: feat/issue-110-task1-grading-teacher-alignment
tags: [grading, task1, taxonomy, prompt, web, calibration]
created: 2026-08-02
---

# Task 1 grading: teacher-sample alignment (issue #110)

## Overview

Incremental alignment of Task 1 grading with real teacher feedback (`raw-data/teacher-granding-sample.md`, bar chart "watching vs participating"). NOT a rewrite. Four independent deliverables ordered by effort-to-impact. Rationale in `plans/reports/advise-260802-1518-task1-grading-vs-teacher.md`.

Base branch: `develop`. Working branch: `feat/issue-110-task1-grading-teacher-alignment`.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Catch the exam's central error (comparative structure) as a first-class taxonomy code, not `OTHER` (low) | P1 |
| 2 | Teach the model overview-quality, body-grouping, and timeless-tense rules via Task 1 guidance | P2 |
| 3 | Surface existing backend `paragraphFeedback` in the web results UI | P2 |
| 4 | Gated: verify `gpt-5.6-luna`, set `OPENAI_MODEL_TASK1` (or fallback `gpt-4o`), measure calibration MAE | P3 |

## Phases

| # | Phase | Status | Depends on |
|---|-------|--------|------------|
| 1 | [Taxonomy COMPARISON_STRUCTURE + doc](./phase-01-start.md) | Completed | — |
| 2 | [Prompt guidance enrichment](./phase-02-prompt-guidance-enrichment.md) | Completed | — |
| 3 | [Web paragraphFeedback wiring](./phase-03-web-paragraph-feedback-wiring.md) | Completed | — |
| 4 | [Gated model verify + calibration](./phase-04-gated-model-verify-and-calibration.md) | Completed | 1, 2 |

Phases 1, 2, 3 touch disjoint files and may run in parallel. Phase 4 must run AFTER 1 and 2 land (it measures the combined prompt/taxonomy effect).

### File ownership (no overlap between parallel phases)

| Phase | Owns (writes) |
|-------|---------------|
| 1 | `apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`, `.../task1-error-taxonomy.test.ts`, `docs/task1-error-taxonomy.md` |
| 2 | `apps/api/src/grading/grading-prompt-builder.ts` (only `TASK_1_FEEDBACK_GUIDANCE` const), `apps/api/src/grading/grading-prompt-builder.test.ts` |
| 3 | `apps/web/src/app/components/GradingResults.tsx`, new `apps/web/test/grading-results-paragraph-feedback.test.tsx` |
| 4 | `docs/system-architecture.md`, optionally `apps/api/src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json` |

Note: Phase 1 and Phase 2 both live under `apps/api/src/grading*`/`ielts-writing-framework` but edit **different files**. `grading-prompt-builder.ts` reads the taxonomy via `TASK1_ERROR_TAXONOMY` import (`grading-prompt-builder.ts:2`); Phase 1's new entry renders automatically through `buildTask1ErrorInstruction()` (`grading-prompt-builder.ts:163`) — no Phase 2 edit needed for the taxonomy to appear. Cross-phase integration point: Phase 2 test that asserts guidance text must not assert taxonomy codes (owned by Phase 1's separate assertion).

## Data flow (what this changes)

1. `TASK1_ERROR_TAXONOMY` array (P1) → consumed by `buildTask1ErrorInstruction()` (single source of truth) → rendered into Task 1 system prompt only (`isTask1` branch, `grading-prompt-builder.ts:221`) AND by `deriveErrorCriterion`/`getDefaultSeverity` for server-side normalization. Adding one entry propagates to prompt + criterion derivation + severity fill with zero schema change (`errorType` is `z.string().optional()`, `grading-contracts.ts:103`).
2. `TASK_1_FEEDBACK_GUIDANCE` (P2) → interpolated only in the `isTask1 ? ... : ...` ternary (`grading-prompt-builder.ts:276`). Task 2 branch is the `else` and is untouched.
3. `paragraphFeedback` (P3) → already produced/persisted backend-side, already flows into `GradingResults` via `result` prop (used by both live grading and `submission-detail-view.tsx:27`). P3 renders the already-existing `GradingParagraphFeedbackSection` component (currently imported nowhere) inside `GradingResults`.
4. Model (P4) → `resolveModelForTask('task1', config)` reads `OPENAI_MODEL_TASK1` env (`grading-openai-runtime.ts:26-31`). Switch = one env var, no code deploy. Calibration harness `apps/api/src/grading-evals/` measures MAE; requires `OPENAI_API_KEY` (live) — an ops action, not a committed test.

## Success Criteria (acceptance)

- [x] `COMPARISON_STRUCTURE` entry (criterion `grammaticalRange`, defaultSeverity `major`) in `TASK1_ERROR_TAXONOMY`; `buildTask1ErrorInstruction()` output contains `COMPARISON_STRUCTURE`; `docs/task1-error-taxonomy.md` table updated.
- [x] `TASK_1_FEEDBACK_GUIDANCE` contains overview-quality rule, body-grouping rule, and timeless-tense rule; Task 2 system prompt **byte-identical** to before (regression: `\n\n\n=== SUB-CRITERIA KEYS ===` spacing and no guidance leak).
- [x] Behavioral prompt intent captured by tests: guidance instructs NOT to raise `MISSING_OVERVIEW` when an overview exists but is poorly foregrounded; instructs NOT to flag `TENSE` merely for absent past tense on a chart with no time reference.
- [x] `paragraphFeedback` overview/body comment+rewrite renders in web `GradingResults`; `subCriteria` (0-10) NOT surfaced as a new UI block.
- [x] Model verified via read-only `/v1/models`; `OPENAI_MODEL_TASK1` set to `gpt-5.6-luna` if available, else fallback `gpt-4o` — documented in `docs/system-architecture.md` (env switch itself is an ops action, noted in PR, not committed).
- [x] Calibration MAE recorded and `<= 0.72` baseline.
- [x] `pnpm --filter @writebuddy/api test` passes; `pnpm --filter @writebuddy/api typecheck` passes; `pnpm --filter @writebuddy/web test` passes.

## Out of scope (locked)

Task 2 path changes · surfacing `subCriteria` (0-10) in UI · turning `MISSING_OVERVIEW` into multi-level bands · hardcoding past-tense for Task 1 · changing `errorType` contract to an enum.

## Validation commands

- API tests: `pnpm --filter @writebuddy/api test`
- API typecheck: `pnpm --filter @writebuddy/api typecheck`
- Web tests: `pnpm --filter @writebuddy/web test` (runner: `node --import tsx --test`, globs `test/*.test.ts test/*.test.tsx src/app/components/*.test.ts`; components render via `renderToStaticMarkup` from `react-dom/server`, no RTL/jsdom)

## Unresolved questions

- `gpt-5.6-luna` real on the configured endpoint + JSON/structured-output compatible? (blocks P4 model switch — verify before setting env.)
- `raw-data/teacher-granding-sample.md` is NOT present in this worktree (`raw-data/` absent, likely gitignored). P4's "add teacher-sample as regression case" needs that source; if unavailable, P4 keeps the eval-case addition optional and records MAE from the existing baseline cases only.

<!-- slug: issue-110-task1-grading-teacher-alignment -->

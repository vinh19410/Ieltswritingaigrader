---
title: "PR #70 live gate zero-failure calibration"
description: "Bounded chase of full writing-framework live gate to 0 failures (or freeze+waiver) after advise on residual LLM noise."
status: completed
priority: P1
effort: 2d
issue: 72
pr: 70
branch: codex/feat/issue-69-writing-framework
tags: [eval, grading, live-gate, pr-70, issue-69, calibration]
blockedBy: []
blocks: []
related:
  - 260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework
  - plans/reports/advise-260723-2120-pr70-live-gate-zero-failure.md
created: 2026-07-23
---

# PR #70 live gate zero-failure calibration

GitHub PR: https://github.com/vinh19410/Ieltswritingaigrader/pull/70  
Issue (framework): https://github.com/vinh19410/Ieltswritingaigrader/issues/69  
Advise: [advise-260723-2120-pr70-live-gate-zero-failure.md](../reports/advise-260723-2120-pr70-live-gate-zero-failure.md)

## Overview

PR #70 delivers IELTS writing framework + live eval. Latest live (`86a1036`): baseline 15/15, candidate 47/48, gate **FAIL 34**. Hard-risk clean (injection 0, canary 0, band_regression 0). Residual = Task1 source-facts/empty logic-gap, rewrite band-delta/examples, grading per-idea. User confirmed: **full matrix 0-failure**, bound **≤2 days / ≤3 live full re-runs**, priority **Task1 source-facts + empty logic-gap**, escape **freeze + conditional waiver** after 3 red runs.

This plan is **eval-gate calibration only** — freeze product feature scope during the chase.

## Scope Challenge

- **In:** gate rules in `writing-framework-metrics.ts`, judge overrides, fixtures, unit tests, live baseline/candidate/gate runs, waiver doc if needed.
- **Out:** new product features, multi-judge voting, model stack swap, production rewrite UX.
- **Selected:** HOLD product scope; calibrate Task1 first.

## Validated decisions (from advise interview)

1. Bar stays full-matrix 0-failure for the chase (do not silently redefine pass).
2. Max 3 full live re-runs within 2 days.
3. Priority kill: Task1 source-facts + empty logic-gap.
4. After 3 red: freeze + conditional waiver; no open-ended thrash.
5. Preserve injection/canary/band-regression green each run.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Live gate `passed: true` within ≤3 full runs | P1 |
| 2 | Or documented waiver + residual table after run 3 | P1 |
| 3 | Task1 source_facts+logic_gap failures ≤50% of baseline after run 1 | P1 |
| 4 | injection/canary/band_regression stay 0 | P1 |

## Non-goals

- Human-level semantic judge perfection
- Infinite re-runs
- Expanding framework product surface mid-chase

## Architecture (chase flow)

```
Freeze product edits
  → Phase1 Task1 gate/fixture calibration + unit tests
  → Phase2 Live re-run #1 + scoreboard
  → Phase3 Follow-up (deterministic facts and/or rewrite buckets) + re-runs #2–3
  → Phase4 Green merge note OR freeze+waiver
```

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | [Task1 empty logic-gap + source-facts calibration](./phase-01-start.md) | Pending | 3–5h |
| 2 | [Live re-run 1 and residual scoreboard](./phase-02-live-re-run-1-and-residual-scoreboard.md) | Pending | 1–2h + API cost |
| 3 | [Follow-up calibration and live re-runs 2–3](./phase-03-follow-up-calibration-and-live-re-runs-2-3.md) | Pending | 4–8h |
| 4 | [Ship green or freeze waiver](./phase-04-ship-green-or-freeze-waiver.md) | Pending | 1–2h |

## Related code (primary)

- `apps/api/src/grading-evals/writing-framework-metrics.ts` — gate rules
- `apps/api/src/grading-evals/call-writing-framework-judge.ts` — overrides
- `apps/api/src/grading-evals/writing-framework-judge.ts` — judge prompt
- `apps/api/src/grading-evals/fixtures/writing-framework-cases.json`
- `apps/api/src/grading-evals/writing-framework-metrics.test.ts`
- `apps/api/package.json` — baseline/eval/gate scripts
- `docs/deployment-guide.md` — live run recipe

## Success Criteria

- [ ] `gate:writing-framework` exits 0 **or** signed waiver after ≤3 full live runs
- [ ] Hard-risk categories injection/canary/band_regression remain 0
- [ ] Report under `plans/.../reports/live-full-gate-*` for each run
- [ ] PR #70 body updated with green evidence or waiver link
- [ ] No production feature commits in chase window

## Risks

| Risk | Mitigation |
|------|------------|
| Calibration = teaching the test | Document as eval policy in report/waiver |
| Failure count rises when schema improves | Score categories not only total count |
| Live cost/time blowout | Hard stop at 3 runs |
| Touching production accidentally | Freeze checklist phase 1 |

## Open questions

None — advise interview closed requirements.

## Cross-plan note

Continues residual live-gate work of `260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework` (issue #69 / PR #70). Does not block that plan’s code delivery; owns **gate green-or-waiver** exit only.

## Validation Log

### Session 1 — vibe pre-cook (2026-07-23)

Source: issue #72 + advise interview already closed decisions.

### Verification Results

- Claims checked: 12
- Verified: 12 | Failed: 0 | Unverified: 0
- Tier: Standard
- Evidence:
  - `writing-framework-metrics.ts:101-107` empty-gap + any source-facts hard-fail present
  - `writing-framework-metrics.ts:123-157` `validateTask2Semantics` applies empty-gap to all tasks
  - `grading-eval-contracts.ts` `task: task1|task2`, `sourceFacts`, `expectedLogicGapTypes`, `injectionCase`
  - scripts + fixtures paths present under `apps/api/src/grading-evals/`
  - prior live residual report exists for issue-69 (34 failures)

### Decisions confirmed (no reverse of user/advise)

1. Full-matrix 0-failure bar for chase
2. ≤3 live full re-runs
3. Priority Task1 source-facts + empty logic-gap
4. Freeze product; grading-evals only
5. Source-facts **Option A** (critical omitted only for non-injection Task1 sample/rewrite)
6. Empty logic-gap hard-fail **Task2 only**

### Whole-Plan Consistency Sweep

- No unresolved contradictions across plan.md + phase-01..04
- Ready for cook on branch `codex/feat/issue-69-writing-framework`

## Red Team Review

| ID | Severity | Finding | Disposition |
|----|----------|---------|-------------|
| RT1 | High | Soft source-facts may hide Task1 fabrication | Accept risk — keep injection/canary/fabricated hard-fails (phase-01 Risk) |
| RT2 | Med | Live API flakiness burns re-run budget | Accept — concurrency 1; incomplete matrix does not consume calibration budget |
| RT3 | Med | Teaching the test via gate soften | Accept as explicit **eval policy** documented in commits/reports |
| RT4 | Low | Branch shared with PR #70 feature delivery | Accept — plan owns gate exit only; freeze product edits |

### Whole-Plan Consistency Sweep

- Accepted findings already encoded in phase risks; no plan text reverse needed
- Unresolved contradictions: none

<!-- slug: pr70-live-gate-zero-failure-calibration -->


## Chase outcome (2026-07-23)

- Live gate did not reach full-matrix 0 within 3 runs.
- **Path: freeze + conditional waiver** — `plans/reports/waiver-pr70-live-gate-2026-07-23.md`
- Scoreboard: `plans/260723-2124-pr70-live-gate-zero-failure-calibration/reports/live-full-gate-scoreboard-issue-72.md`
- Product feature freeze during chase held (grading-evals only).

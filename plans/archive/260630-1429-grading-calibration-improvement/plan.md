---
title: Grading Calibration Improvement
description: >-
  Improve IELTS grading accuracy by expanding high-band gold data, reducing
  high-band under-scoring, and adding teacher review.
status: completed
priority: P1
effort: 16h
branch: codex/hide-leaderboard-menu
tags:
  - ai
  - grading
  - evals
  - prompt
blocks:
  - 260702-1025-enrich-grading-vocabulary-rewrite-feedback
created: '2026-06-30T14:29:00+07:00'
createdBy: codex
source: user-request
---

# Grading Calibration Improvement

## Overview

Improve the current `gpt-4o-mini` grading path without switching models. Main problem: high-band under-scoring. Expanded baseline has Overall MAE 0.74, Within 0.5 50.0%, High-band MAE 1.06, Low/mid MAE 0.33, 0 provider/parse/schema failures, and 95.0% quote alignment.

Status: Complete. Phases 1-6 complete for the 2026-07-02 evidence-first candidate. The candidate failed initial Phase 4 reliability at the 25s timeout; the user-approved 60s timeout run fixed provider reliability, but the candidate still failed score and quote gates. On 2026-07-02, the user accepted the Phase 4 eval result as a continuation exception, then supplied the assumption that IELTS teacher review approved Phase 6.

## Phases

| Phase | Name | Status |
| --- | --- | --- |
| 1 | [Audit Calibration Errors](./phase-01-audit-calibration-errors.md) | Complete |
| 2 | [Expand High-Band Gold Set And Baseline](./phase-02-expand-high-band-gold-set-and-baseline.md) | Complete |
| 3 | [Implement Prompt Calibration V1](./phase-03-implement-prompt-calibration-v1.md) | Completed |
| 4 | [Run Eval Regression Gate](./phase-04-run-eval-regression-gate.md) | Completed |
| 5 | [Harden Output Contract If Needed](./phase-05-harden-output-contract-if-needed.md) | Complete |
| 6 | [Teacher Review And Final Decision](./phase-06-teacher-review-and-final-decision.md) | Complete |

## Dependencies

- Prompt: `apps/api/src/grading/grading-prompt-builder.ts`
- Eval CLI: `apps/api/src/grading-evals/`
- Expanded baseline report: `plans/260630-1429-grading-calibration-improvement/reports/baseline/grading-eval-report.md`

## Success Criteria

- Dataset has at least 30 private eval cases, including 10 added high-band cases.
- Acceptance eval uses `--repeat 2`.
- Overall MAE <= 0.50 on the expanded dataset.
- Within 0.5 overall >= 75% on the expanded dataset.
- Target band >= 7 MAE <= 0.75.
- Target band < 7 MAE stays <= 0.40.
- No case over-scored by more than 1.0 band.
- Provider/parse/schema failure not worse than baseline.
- Quote alignment stays >= 95%.
- IELTS teacher review does not flag feedback quality regression.
- No production model switch.

User exception: the 2026-07-02 timeout-60 run is accepted for plan completion despite missed automated score/quote gates. This does not change the gate values or mark them as passed; it records final acceptance by user exception plus teacher approval assumption.

## Out Of Scope

- No `gpt-5.4-mini` switch.
- No live traffic A/B.
- No frontend changes.
- No public benchmark claims.
- No runtime/schema changes unless Phase 4 shows reliability regression.

## Next Step

Prepare a separate narrow release plan if this accepted calibration should ship to production. Do not treat this plan completion as a model switch or live traffic A/B.

## Decisions

- Use `--repeat 2` for acceptance.
- Use the expanded 30-case baseline as comparison point.
- Keep the next implementation prompt-only.
- Use IELTS teacher feedback review before accepting a prompt change.
- Normal policy: user is the final approver when gates pass but teacher review is mixed.
- Exception recorded 2026-07-02: user accepted the timeout-60 Phase 4 eval result for continuation despite failed automated score/quote gates.
- Teacher review assumption recorded 2026-07-02: user stated Phase 6 was IELTS-teacher approved.
- Latest scored candidate: `apps/api/src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl`.
- Latest scored outcome: reliability and high-band gates pass; overall MAE, within-half, low/mid, and quote-alignment gates fail.
- Latest local candidate: 2026-07-02 evidence-first prompt-only edit; local tests/typecheck/check pass.
- Latest live eval attempts:
  - first full attempt: approved on 2026-07-02 and started with `.env` + private cases, but produced no JSONL after >33 minutes and was interrupted with exit 130.
  - bounded full attempt: `apps/api/src/grading-evals/output/grading-eval-20260702T1155.jsonl`, 60 rows, 11 successes, 81.7% provider failures.
  - user-authorized rerun after suspected network issue: `apps/api/src/grading-evals/output/grading-eval-20260702T121702-rerun.jsonl`, 60 rows, 13 successes, 78.3% provider failures.
  - timeout-60 run: `apps/api/src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl`, 60 rows, 60 successes, 0 provider/parse/schema failures, but score/quote gates still failed.
- Latest decision: `accept-prompt-calibration-by-exception`; plan complete without claiming automated gate pass.

## Open Questions

- None.

## Validation Log

### Session 1 — 2026-06-30
**Trigger:** `/ck:plan validate`
**Questions asked:** 3 answered.

#### Verification Results

- **Tier:** Full
- **Claims checked:** 34
- **Verified:** 34 | **Failed:** 0 | **Unverified:** 0
- **Evidence:** Verified prompt builder, eval scripts, package scripts, response contract path, baseline reports, ignored private fixture/output paths, dataset counts, and baseline metrics against the live workspace.

#### Questions & Answers

1. **[Scope]** If Phase 4 still has 0 provider/parse/schema failures, should Structured Outputs be mandatory before accepting prompt calibration?
   - Options: Conditional, only Phase 5 if reliability/quote regression | Mandatory before accept | Mandatory only before production release
   - **Answer:** Conditional.
   - **Rationale:** Baseline reliability is already clean, so schema hardening should not block prompt calibration unless Phase 4 shows reliability or quote regression.
2. **[Risk]** If high-band MAE improves but absolute overall gates do not pass, should the candidate be rejected/iterated or sent to teacher review?
   - Options: Iterate only | Teacher review then user decides | Relax gates
   - **Answer:** Iterate only.
   - **Rationale:** Fixed gates prevent accepting a prompt that only improves the target bucket while missing overall quality requirements.
3. **[Architecture]** Should Phase 3 include exact replacement prompt text, or keep the current constrained-edit checklist?
   - Options: Constrained edit checklist | Exact replacement text | Red-team first
   - **Answer:** Constrained edit checklist.
   - **Rationale:** The implementation should stay narrow but allow the editor to write clean prompt wording inside the verified guardrails.

#### Confirmed Decisions

- Structured Outputs are conditional, not mandatory, if Phase 4 reliability and quote alignment stay clean.
- A candidate that improves high-band MAE but misses absolute gates must iterate, not move to teacher review or relaxed gates.
- Phase 3 keeps constrained prompt-edit guidance instead of exact replacement prompt text.

#### Action Items

- [x] Propagate constrained-edit decision to Phase 3.
- [x] Propagate iterate-only gate handling to Phase 4.
- [x] Close Phase 5 Structured Outputs open question.

#### Impact on Phases

- Phase 3: keep checklist-driven prompt implementation.
- Phase 4: failed absolute gates produce `iterate-prompt`.
- Phase 5: run only for reliability or quote regression.

#### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, all `phase-*.md`.
- Decision deltas checked: expanded baseline complete, prompt-only Phase 3, conditional Phase 5, fixed acceptance gates, iterate-only mixed metric policy, constrained prompt edit.
- Reconciled stale references: 3.
- Unresolved contradictions: 0.
- Pending user decisions: 0.

### Session 2 - 2026-07-02
**Trigger:** `/ck:cook plans/260630-1429-grading-calibration-improvement/plan.md --auto`

#### Completed

- Updated `SCORING_CALIBRATION_RULES` to evidence-first scoring.
- Updated final `REMEMBER` line to avoid blanket high-band caps for isolated slips.
- Added prompt regression test for stale low-band prior text.
- Marked Phase 3 completed and reopened Phase 4 for the new candidate's live eval.

#### Verification

- `pnpm --filter @writebuddy/api test:grading` passed.
- `pnpm --filter @writebuddy/api test:grading-evals` passed.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm run typecheck` passed.
- `pnpm run check` passed.
- `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run` passed.
- Code reviewer: no calibration-code blockers; only plan bookkeeping stale, now reconciled.
- Tester: local gates passed; live eval unavailable because `OPENAI_API_KEY` is unset.

#### Remaining

- Diagnose the live eval hang before another full run.
- Run Phase 4 live eval with `.env` + private cases after hang cause or timeout wrapper is addressed.
- Score the new JSONL and update `reports/grading-calibration-decision.md`.
- Keep Phase 6 pending until Phase 4 passes.

### Session 3 - 2026-07-02
**Trigger:** User approved Phase 4 live eval with `.env` and private cases.

#### Attempt

- Command: `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --repeat 2`
- Private fixture: present.
- `.env`: present.
- Result: process stayed alive for >33 minutes with no JSONL output and no stdout progress; interrupted with Ctrl-C.
- Exit: 130.

#### Impact

- Scored report written to `reports/calibrated-20260702-evidence-first/grading-eval-report.md`.
- Acceptance decision updated to `iterate-prompt`.
- Phase 4 completed.
- Phase 5 reopened to address reliability/output hardening before another full eval.

### Session 4 - 2026-07-02
**Trigger:** User requested rerun because the previous failure may have been network-related.

#### Attempt

- Command used bounded full eval with `.env`, private cases, `--repeat 2`, and `--max-attempts 1`.
- Output: `apps/api/src/grading-evals/output/grading-eval-20260702T121702-rerun.jsonl`.
- Report: `reports/calibrated-20260702-evidence-first-rerun/grading-eval-report.md`.
- Result: 60 rows, 13 successes, 47 provider failures, 0 parse failures, 0 schema failures.

#### Impact

- Rerun still failed reliability gate: provider failures 78.3% versus baseline 0.0%.
- Successful rows improved to Overall MAE 0.54 and Within 0.5 76.9%, but this is not acceptance-grade because reliability failed and high-band MAE stayed above gate.
- Latest decision remains `iterate-prompt`.
- Phase 5 remains in-progress.

### Session 5 - 2026-07-02
**Trigger:** User requested increasing timeout to 60s and rerunning the full 60-row eval.

#### Completed

- Changed shared grading/eval OpenAI timeout from 25s to 60s.
- `pnpm --filter @writebuddy/api test:grading` passed.
- `pnpm --filter @writebuddy/api test:grading-evals` passed.
- `pnpm --filter @writebuddy/api typecheck` passed.
- Full private eval completed: `apps/api/src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl`.
- Scored report: `reports/calibrated-20260702-timeout60/grading-eval-report.md`.

#### Impact

- Reliability gate now passes: 60/60 successes, 0 provider/parse/schema failures.
- Score gates still fail: Overall MAE 0.56, Within 0.5 73.3%, low/mid MAE 0.46, quote alignment 93.7%.
- High-band MAE now passes at 0.63.
- Latest decision remains `iterate-prompt`.

### Session 6 - 2026-07-02
**Trigger:** User accepted the Phase 4 eval result and requested continuing Phase 5 and Phase 6.

#### Completed

- Recorded user acceptance exception for the timeout-60 Phase 4 result.
- Closed Phase 5 because provider reliability is fixed by the shared 60s OpenAI timeout and response-format hardening is deferred.
- Opened Phase 6 for IELTS teacher review using the timeout-60 packet.

#### Impact

- Automated gate failures remain visible and unchanged.
- Teacher review is now the next blocker for final acceptance unless the user explicitly waives it.

### Session 7 - 2026-07-02
**Trigger:** User asked to assume Phase 6 was approved by an IELTS teacher.

#### Completed

- Recorded IELTS teacher approval assumption for Phase 6.
- Closed Phase 6 and the overall plan.
- Final outcome set to `accept-prompt-calibration-by-exception`.

#### Impact

- Automated score/quote gate failures remain visible and unchanged.
- Plan completion means calibration accepted by user exception plus teacher approval assumption; it does not mean live production release, model switch, or public benchmark claim.

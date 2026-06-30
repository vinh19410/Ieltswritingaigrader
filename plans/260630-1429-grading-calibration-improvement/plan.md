---
title: Grading Calibration Improvement
description: Improve IELTS grading accuracy by expanding high-band gold data, reducing high-band under-scoring, and adding teacher review.
status: in-progress
priority: P1
effort: 16h
branch: codex/hide-leaderboard-menu
tags:
  - ai
  - grading
  - evals
  - prompt
created: '2026-06-30T14:29:00+07:00'
createdBy: codex
source: user-request
---

# Grading Calibration Improvement

## Overview

Improve the current `gpt-4o-mini` grading path without switching models. Main problem: high-band under-scoring. Expanded baseline has Overall MAE 0.74, Within 0.5 50.0%, High-band MAE 1.06, Low/mid MAE 0.33, 0 provider/parse/schema failures, and 95.0% quote alignment.

Status: Phases 1-2 complete. Phase 3 candidate was implemented and rolled back after Phase 4 quote-alignment failure under production timeout parity. Next step is another prompt/output iteration before teacher review.

## Phases

| Phase | Name | Status |
| --- | --- | --- |
| 1 | [Audit Calibration Errors](./phase-01-audit-calibration-errors.md) | Complete |
| 2 | [Expand High-Band Gold Set And Baseline](./phase-02-expand-high-band-gold-set-and-baseline.md) | Complete |
| 3 | [Implement Prompt Calibration V1](./phase-03-implement-prompt-calibration-v1.md) | In Progress |
| 4 | [Run Eval Regression Gate](./phase-04-run-eval-regression-gate.md) | Complete |
| 5 | [Harden Output Contract If Needed](./phase-05-harden-output-contract-if-needed.md) | Complete |
| 6 | [Teacher Review And Final Decision](./phase-06-teacher-review-and-final-decision.md) | Pending |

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

## Out Of Scope

- No `gpt-5.4-mini` switch.
- No live traffic A/B.
- No frontend changes.
- No public benchmark claims.
- No runtime/schema changes unless Phase 4 shows reliability regression.

## Next Step

Iterate prompt/output strategy, then rerun Phase 4 with production timeout parity. Do not start teacher review until automated gates pass.

## Decisions

- Use `--repeat 2` for acceptance.
- Use the expanded 30-case baseline as comparison point.
- Keep the next implementation prompt-only.
- Use IELTS teacher feedback review before accepting a prompt change.
- User is the final approver only when gates pass but teacher review is mixed.
- Latest attempted candidate: `apps/api/src/grading-evals/output/grading-eval-20260630T124345.jsonl`.
- Latest automated outcome: score gates pass, quote-alignment gate fails; outcome `iterate-prompt`.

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

---
phase: 4
title: Run Eval Regression Gate
status: completed
priority: P1
effort: 3h
dependencies:
  - 3
---

# Phase 4: Run Eval Regression Gate

## Context Links

- Eval CLI: `apps/api/src/grading-evals/run-grading-eval.ts`
- Scorer: `apps/api/src/grading-evals/score-grading-eval.ts`
- Expanded baseline report: `reports/baseline/grading-eval-report.md`
- Expanded baseline details: `reports/baseline/grading-eval-details.json`
- Expanded baseline run: `apps/api/src/grading-evals/output/grading-eval-20260630T091041.jsonl`

## Overview

Run the expanded private dataset after prompt calibration and compare against the expanded baseline from Phase 2. Accept the prompt only if quality improves where intended and does not regress elsewhere.

Current state: completed for the 2026-07-02 evidence-first prompt-only candidate. The first full live run hung with no JSONL; the 25s bounded full run and user-authorized rerun failed reliability. A later user-approved 60s timeout run fixed provider reliability but still failed score and quote gates. Original gate decision was `iterate-prompt`; on 2026-07-02, the user accepted the Phase 4 eval result as a continuation exception so teacher review can start without claiming automated gate pass.

## Key Insights

- Expanded baseline uses 30 cases and 60 requests.
- Baseline metrics: Overall MAE 0.74, Within 0.5 50.0%, High-band MAE 1.06, Low/mid MAE 0.33.
- Acceptance requires `--repeat 2`.
- Expanded baseline must be the comparison point, not the original 20-case report.
- Acceptance must be based on metrics set before seeing the new result.

## Requirements

<!-- Updated: Validation Session 1 - iterate-only mixed metric policy confirmed -->

- Functional: run `gpt-4o-mini` only for prompt regression.
- Functional: use the expanded `src/grading-evals/fixtures/private/cases.json`.
- Functional: score into this plan's `reports/` folder.
- Functional: if high-band MAE improves but any absolute acceptance gate fails, record `iterate-prompt`; do not relax gates or send the candidate to teacher review as an acceptance path.
- Non-functional: do not reuse a selectively chosen run.

## Architecture

```text
expanded baseline from Phase 2
  + prompt v1
  -> eval:grading --models gpt-4o-mini --repeat 2
  -> score:grading-eval
  -> compare expanded baseline vs candidate
  -> accept / reject / iterate
```

## Related Code Files

- Read/run: `apps/api/src/grading-evals/`
- Create: `plans/260630-1429-grading-calibration-improvement/reports/calibrated/grading-eval-report.md`
- Create: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-decision.md`

## Implementation Steps

1. Confirm Phase 3 tests/typecheck passed after prompt edit.
2. Run eval tests again if code changed since Phase 3:
   ```bash
   pnpm --filter @writebuddy/api test:grading-evals
   ```
3. Run API typecheck again if code changed since Phase 3:
   ```bash
   pnpm --filter @writebuddy/api typecheck
   ```
4. Run calibrated prompt eval once:
   ```bash
   pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --repeat 2
   ```
5. Score the new JSONL:
   ```bash
   pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/<calibrated-run>.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/calibrated
   ```
6. Compare against baseline:
   - overall MAE;
   - within 0.5;
   - high-band MAE;
   - low/mid MAE;
   - over-score count;
   - quote alignment;
   - provider/parse/schema failures;
   - p95 latency and cost.
7. Inspect worst cases manually from scrubbed details:
   - improved high-band cases;
   - any low/mid regression;
   - any over-score > 1.0;
   - cases with quote alignment drop.
8. If any absolute gate fails, set decision outcome to `iterate-prompt` even when high-band MAE improves.
9. Write `reports/grading-calibration-decision.md`.
10. If the run fails a gate, do not rerun until the failure mode is understood. Record the failed candidate.

## Acceptance Gates

| Gate | Accept if |
| --- | --- |
| Dataset | >= 30 cases |
| Repeat | `--repeat 2` |
| Overall MAE | <= 0.50 |
| Within 0.5 overall | >= 75% |
| High-band MAE | <= 0.75 |
| Low/mid MAE | <= 0.40 |
| Over-score risk | no over-score > 1.0 band |
| Reliability | provider/parse/schema failure <= baseline |
| Quote alignment | >= 95% |

Additional comparison gates:

| Gate | Accept if |
| --- | --- |
| High-band direction | better than baseline 1.06 MAE |
| Low/mid guardrail | not worse than baseline 0.33 by more than 0.07 |
| Reliability | baseline is 0 provider/parse/schema failures; candidate should stay 0 |
| Run selection | use the first complete calibrated `--repeat 2` run, not the best of multiple runs |

## Todo List

- [x] Tests pass.
- [x] Typecheck passes.
- [x] Sample eval dry-run passes.
- [x] User approved live eval with `.env` and private cases.
- [x] First full live eval attempt started.
- [x] Eval runner hang bounded with a safe timeout/reporting strategy for the retry.
- [x] New live eval run completed for the 2026-07-02 candidate.
- [x] Scored report generated for the 2026-07-02 candidate.
- [x] Baseline comparison written for the 2026-07-02 candidate.
- [x] Accept/reject decision recorded for the 2026-07-02 candidate.
- [x] User-authorized rerun after suspected network issue completed and scored.
- [x] User-authorized timeout-60 run completed and scored.

## Success Criteria

- User can approve or reject prompt change from one report.
- No production release happens without passing gates.
- Candidate report and decision report cite the exact JSONL run path.
- Failed gates are explicit, not hidden in prose.

## Risk Assessment

- Risk: repeat 2 doubles cost. Mitigation: one model only; expected cost remains low.
- Risk: model variance hides effect. Mitigation: compare averages and worst cases.
- Risk: rerun shopping. Mitigation: use first complete run unless provider failure requires a documented rerun.
- Risk: high-band improves but low/mid inflates. Mitigation: low/mid guardrail is a hard gate.

## Security Considerations

- Raw JSONL remains ignored.
- Reports omit essay text.

## Next Steps

- If accepted, Phase 6 runs teacher review and writes final decision.
- If score gates fail, iterate the prompt before teacher review unless the user records an explicit continuation exception.
- If rejected due schema/reliability, Phase 5 handles output contract hardening.

## Progress Notes

### 2026-07-02

- Phase 3 prompt-only implementation completed locally.
- `pnpm --filter @writebuddy/api test:grading` passed.
- `pnpm --filter @writebuddy/api test:grading-evals` passed.
- `pnpm --filter @writebuddy/api typecheck` passed.
- `pnpm run typecheck` passed.
- `pnpm run check` passed.
- `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run` passed.
- Live eval was not run because `OPENAI_API_KEY` is unset.

### 2026-07-02 Live Attempt

- User approved use of `.env` credentials and private cases.
- Command started: `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --repeat 2`.
- Process remained alive for >33 minutes with 0 CPU, no JSONL output, and no stdout progress.
- Interrupted with Ctrl-C; command exited 130.
- `apps/api/src/grading-evals/output/` still only contains previous 2026-06-30 JSONL files.
- No scoring command was run because there was no new JSONL.

### 2026-07-02 Bounded Full Run

- Smoke diagnostic: 1 private row completed successfully and wrote `apps/api/src/grading-evals/output/grading-eval-20260702T1152-smoke.jsonl`.
- Bounded command completed: `--repeat 2 --max-attempts 1 --output src/grading-evals/output/grading-eval-20260702T1155.jsonl`.
- Scored report: `reports/calibrated-20260702-evidence-first/grading-eval-report.md`.
- Result: 60 rows, 11 successes, 81.7% provider failures, 0 parse failures, 0 schema failures.
- Metrics on successful rows: Overall MAE 0.73, Within 0.5 72.7%, quote alignment 90.9%.
- Decision: reject candidate for acceptance; outcome `iterate-prompt`.

### 2026-07-02 Authorized Rerun

- User requested rerun because previous failure may have been network-related.
- Bounded command completed: `--repeat 2 --max-attempts 1 --output src/grading-evals/output/grading-eval-20260702T121702-rerun.jsonl`.
- Scored report: `reports/calibrated-20260702-evidence-first-rerun/grading-eval-report.md`.
- Result: 60 rows, 13 successes, 78.3% provider failures, 0 parse failures, 0 schema failures.
- Metrics on successful rows: Overall MAE 0.54, Within 0.5 76.9%, high-band MAE 0.79, low/mid MAE 0.25, quote alignment 83.3%.
- Decision remains `iterate-prompt`; reliability failed versus baseline 0.0% provider failures and teacher review remains blocked.

### 2026-07-02 Timeout-60 Full Run

- User requested increasing timeout to 60s and rerunning the 60-row full eval.
- Shared grading/eval timeout changed to 60s in `apps/api/src/grading/grading-openai-runtime.ts`.
- Tests passed: `pnpm --filter @writebuddy/api test:grading`, `pnpm --filter @writebuddy/api test:grading-evals`, `pnpm --filter @writebuddy/api typecheck`.
- Bounded command completed: `--repeat 2 --max-attempts 1 --output src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl`.
- Scored report: `reports/calibrated-20260702-timeout60/grading-eval-report.md`.
- Result: 60 rows, 60 successes, 0 provider failures, 0 parse failures, 0 schema failures.
- Metrics: Overall MAE 0.56, Within 0.5 73.3%, high-band MAE 0.63, low/mid MAE 0.46, no over-score > 1.0, quote alignment 93.7%.
- Decision remains `iterate-prompt`; reliability passed, but overall, within-half, low/mid, and quote gates failed.
- Later user decision: accept the Phase 4 eval result for continuation as `user-accepted-eval-exception`; proceed to Phase 6 teacher review without marking failed gates as passed.

## Open Questions

- None.

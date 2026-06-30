---
phase: 4
title: Run Eval Regression Gate
status: complete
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
- [x] New eval run completed.
- [x] Scored report generated.
- [x] Baseline comparison written.
- [x] Accept/reject decision recorded.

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
- If score gates fail, iterate the prompt before teacher review.
- If rejected due schema/reliability, Phase 5 handles output contract hardening.

## Open Questions

- None.

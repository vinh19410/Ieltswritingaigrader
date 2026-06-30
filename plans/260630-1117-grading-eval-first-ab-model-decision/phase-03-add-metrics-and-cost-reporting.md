---
phase: 3
title: Add Metrics And Cost Reporting
status: completed
priority: P1
effort: 4h
dependencies:
  - 2
---

# Phase 3: Add Metrics And Cost Reporting

## Context Links

- Current cost helper: `apps/api/src/ai-usage-log/model-pricing.ts`
- Quote alignment helper: `packages/contracts/src/grading-error-quote-alignment.ts`
- Current grading tests: `apps/api/src/grading/grading.service.spec.ts`

## Overview

Score model outputs against the gold dataset. Report accuracy, stability, feedback usefulness proxies, schema reliability, latency, and estimated cost.

## Key Insights

- Band accuracy alone can reward generic feedback.
- Human blind review is best for feedback usefulness, but automated proxies still catch regressions.
- Pricing table currently only includes old `gpt-5.4-mini` assumptions; eval should not silently return zero cost for unknown models.

## Requirements

- Functional: compute metrics from JSONL output and dataset targets.
- Functional: emit Markdown summary plus CSV/JSON detail.
- Non-functional: metrics deterministic and reproducible from stored runner outputs.
- Acceptance: decision report has enough data to decide whether model change is justified.

## Architecture

```
runner output JSONL + gold cases
  -> metric calculator
  -> per-case deltas
  -> aggregate by model
  -> markdown report
```

Core metrics:

| Area | Metric |
| --- | --- |
| Score accuracy | overall MAE, per-criterion MAE, exact band %, within 0.5 band % |
| Stability | std dev across repeats, max band swing per case |
| Reliability | parse failure %, schema failure %, non-stop finish reason % |
| Evidence quality | quote alignment %, error examples per 250 words, missing error examples |
| Feedback usefulness | rubric-specific weakness/suggestion count, optional human blind rank |
| Runtime | p50/p95 latency, prompt/completion/total tokens |
| Cost | estimated cost/request and cost/100 essays |

## Related Code Files

- Create: `apps/api/src/grading-evals/score-grading-eval.ts` — metric calculator.
- Create: `apps/api/src/grading-evals/grading-eval-metrics.ts` — pure metric helpers.
- Create: `apps/api/src/grading-evals/write-grading-eval-report.ts` — Markdown/CSV/JSON writer.
- Modify: `apps/api/src/ai-usage-log/model-pricing.ts` — add current model pricing entries only after confirming official/account pricing.
- Add tests near helpers if existing test layout supports it.

## Implementation Steps

1. Parse runner JSONL and join by `caseId`.
2. Compute band deltas:
   - `abs(predicted - target)` for overall and each criterion;
   - exact match and within-0.5 pass flags.
3. Compute reliability from runner metadata.
4. Reuse quote alignment helper to measure extractable inline error examples.
5. Compute feedback proxy metrics from `strengths`, `weaknesses`, `suggestions`, and descriptions.
6. Add optional `humanReview` CSV template:
   - case id, model A/B anonymized, better feedback, reason.
7. Estimate cost using pricing map and fail loudly for unknown model pricing unless `--allow-unknown-cost` is passed.
8. Write report to `plans/260630-1117-grading-eval-first-ab-model-decision/reports/`.
9. Add tests for metric helpers with fixed synthetic outputs.

## Todo List

- [x] Metrics cover score, reliability, evidence, latency, cost.
- [x] Unknown pricing cannot silently become zero in decision report.
- [x] Report hides full essay text by default.
- [x] Optional human blind review template included.

## Success Criteria

- [x] Report ranks every candidate by quality and cost.
- [x] Report shows both average and worst-case score errors.
- [x] At least one feedback-quality signal is present beyond band score.
- [x] Metric helper tests pass.

## Risk Assessment

- Risk: automated feedback proxies are weak. Mitigation: optional blind human review for sampled outputs.
- Risk: cost data stale. Mitigation: explicit pricing confirmation step before final decision.
- Risk: average hides high-band failures. Mitigation: report by band bucket and worst cases.

## Security Considerations

- Markdown summary should use case ids, not full essays.
- CSV/JSON detail with model output stays in ignored output unless scrubbed.
- Do not publish benchmark numbers outside team without rights to cases and scoring process.

## Next Steps

- Phase 4 runs the controlled A/B matrix and produces real metrics.

---
phase: 4
title: Run A/B Experiments
status: in-progress
priority: P1
effort: 2h
dependencies:
  - 3
---

# Phase 4: Run A/B Experiments

## Context Links

- Runner from Phase 2.
- Metrics/reporting from Phase 3.
- Current model default: `OPENAI_MODEL` fallback in `apps/api/src/grading/grading.service.ts`.

## Overview

Run the eval matrix on the private dataset. Keep variables controlled so any quality change can be attributed to model/prompt/schema choices.

Current blocker: private teacher-scored eval data, final candidate list, and user-approved cost cap are still missing. The synthetic fixture dry-run passes, but no real provider smoke/full matrix has been run.

## Key Insights

- First A/B should isolate model only: same prompt, same token budget, same parser.
- If model-only gain is small, next experiment should test prompt/schema hardening before default switch.
- Repeats catch instability; one run per model can be misleading.

## Requirements

- Functional: compare current default model against candidate model(s).
- Functional: produce anonymized report with metrics and top failure cases.
- Non-functional: rate limit friendly, cost capped, reproducible command logged.
- Acceptance: experiment can be rerun from commands in report.

## Architecture

Experiment ladder:

1. **Baseline:** current `gpt-4o-mini` config.
2. **Candidate model:** proposed better model via `--models`.
3. **Optional candidate schema:** same best model with stricter Structured Outputs path if Phase 5 recommends it.

## Related Code Files

- No required code changes if Phases 1-3 complete.
- Create output artifacts under:
  - `apps/api/src/grading-evals/output/` for raw ignored JSONL.
  - `plans/260630-1117-grading-eval-first-ab-model-decision/reports/` for scrubbed summary.

## Implementation Steps

1. Confirm final candidate list and cost cap.
2. Run dry-run:
   ```bash
   pnpm --filter @writebuddy/api eval:grading -- --input <private-file> --models <models> --dry-run
   ```
3. Run a small smoke matrix: 3 cases x all models x 1 repeat.
4. Run full matrix: 20-30 cases x all models x 2 repeats.
5. Score outputs and generate report.
6. Inspect worst cases:
   - inflated high-band;
   - under-scored low-band;
   - generic feedback;
   - hallucinated or unaligned error quotes;
   - schema/parse failure.
7. If human reviewer available, blind-rank 5-10 paired outputs and append result.
8. Freeze the report as decision input. Do not rerun selectively to chase a preferred answer.

## Todo List

- [ ] Candidate list confirmed.
- [ ] Smoke matrix passes against real provider output.
- [ ] Full A/B matrix run once.
- [ ] Metrics report generated.
- [ ] Worst-case review completed.
- [ ] Human blind review completed or explicitly skipped.

## Success Criteria

- [ ] Report includes command, date, model list, case count, repeat count.
- [ ] Every candidate has quality, reliability, latency, and cost metrics.
- [ ] Worst 5 cases per model are listed by id with short reason.
- [ ] No raw essay text appears in scrubbed report.

## Risk Assessment

- Risk: model access differs by environment. Mitigation: candidate list is env-driven and smoke-tested first.
- Risk: cost overrun. Mitigation: smoke first, low concurrency, explicit case limit.
- Risk: results biased by prompt built for one model. Mitigation: model-only pass first; prompt/schema pass is separate.

## Security Considerations

- Use local `.env`; never paste API keys into plan/report.
- Keep private input and raw outputs ignored.
- If sharing report, use scrubbed plan report only.

## Next Steps

- Phase 5 applies decision gates and chooses next technical move.

---
phase: 1
title: Audit Calibration Errors
status: complete
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Audit Calibration Errors

## Context Links

- Baseline report: `../260630-1117-grading-eval-first-ab-model-decision/reports/grading-eval-report.md`
- Detail JSON: `../260630-1117-grading-eval-first-ab-model-decision/reports/grading-eval-details.json`
- Prompt: `apps/api/src/grading/grading-prompt-builder.ts`

## Overview

Create a concise error taxonomy before changing the prompt. Focus on why `gpt-4o-mini` under-scores band 7-8 essays.

## Key Insights

- `gpt-4o-mini` under-scored 15/20 cases and over-scored none.
- Band < 7 is acceptable: MAE 0.31, 13/13 within 0.5.
- Band >= 7 is weak: MAE 1.21, 0/7 within 0.5.
- Worst average criterion deltas: Coherence/Cohesion and Grammar.

## Requirements

- Functional: produce `reports/grading-calibration-error-audit.md`.
- Functional: include signed deltas by case id, not raw essay text.
- Functional: separate Task 1 vs Task 2 and high-band vs low/mid-band.
- Non-functional: do not print private essays or teacher notes.

## Architecture

```text
baseline JSONL + detail JSON
  -> bands-only extraction
  -> signed delta table
  -> error taxonomy
  -> prompt-change hypotheses
```

## Related Code Files

- Read: `apps/api/src/grading/grading-prompt-builder.ts`
- Read: `apps/api/src/grading-evals/output/grading-eval-20260630T070813.jsonl`
- Read: `plans/260630-1117-grading-eval-first-ab-model-decision/reports/grading-eval-details.json`
- Create: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-error-audit.md`

## Implementation Steps

1. Extract bands only from JSONL: case id, model, predicted overall and four criteria.
2. Join with detail JSON targets to compute signed deltas.
3. List all `gpt-4o-mini` cases where absolute overall delta >= 1.0.
4. Group errors by target band bucket: < 7 and >= 7.
5. Group errors by task: Task 1 and Task 2.
6. Identify whether the current prompt's conservative rules plausibly cap high-band essays.
7. Write 3-5 prompt-change hypotheses with expected metric impact.

## Todo List

- [x] Bands-only extraction completed.
- [x] Signed deltas computed.
- [x] High-band under-score cases summarized.
- [x] Prompt-change hypotheses written.
- [x] No private essay text included.

## Success Criteria

- Audit explains the high-band failure pattern without exposing raw learner content.
- Audit gives concrete prompt edits for Phase 3.
- Audit identifies low/mid-band guardrails to prevent inflation.

## Risk Assessment

- Risk: signed deltas still do not explain root cause. Mitigation: inspect sanitized teacher notes only if available and safe.
- Risk: overfitting to 7 high-band cases. Mitigation: require low/mid regression gate.

## Security Considerations

- Do not paste raw essays or feedback quotes into report.
- Keep raw JSONL ignored.

## Next Steps

- Phase 2 expands the high-band dataset and runs a fresh baseline.
- Phase 3 implements the smallest prompt change supported by this audit plus the expanded baseline.

## Open Questions

- None. Teacher notes were not used.

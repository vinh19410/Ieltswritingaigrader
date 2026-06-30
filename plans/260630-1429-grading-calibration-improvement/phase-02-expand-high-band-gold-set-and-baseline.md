---
phase: 2
title: Expand High-Band Gold Set And Baseline
status: complete
priority: P1
effort: 4h
dependencies:
  - 1
---

# Phase 2: Expand High-Band Gold Set And Baseline

## Context Links

- Fixture guide: `apps/api/src/grading-evals/fixtures/README.md`
- Private fixture: `apps/api/src/grading-evals/fixtures/private/cases.json`
- Loader/schema: `apps/api/src/grading-evals/load-grading-eval-cases.ts`
- Baseline report: `../260630-1117-grading-eval-first-ab-model-decision/reports/grading-eval-report.md`

## Overview

Add 10 more high-band teacher-scored essays before final calibration decision. Then run a fresh `gpt-4o-mini --repeat 2` baseline on the expanded dataset before editing the prompt.

Current status: complete. 10 additional high-band KeenIELTS scored samples were added, balanced as 5 Task 1 and 5 Task 2, and the expanded `gpt-4o-mini --repeat 2` baseline report was generated. Human review is still required before final acceptance.

## Key Insights

- Previous high-band sample was only 7 cases; current high-band sample is 17 cases.
- Current target band >= 7 MAE is 1.21 with 0/7 within 0.5.
- Adding cases before prompt edits avoids overfitting to the existing 20-case set.
- Expanded baseline is required because new prompt results must compare against the same dataset.
- User confirmed the 10 added high-band cases should be balanced across Task 1 and Task 2.

## Requirements

- Functional: add 10 sanitized high-band cases to private fixture.
- Functional: each case has overall and all four criterion target bands.
- Functional: target new cases should be band 7.0-8.0, with teacher labels.
- Functional: run dry-run validation and expanded baseline.
- Non-functional: no raw learner data committed.

## Architecture

```text
teacher-scored high-band essays
  -> redacted private cases.json
  -> dry-run validation
  -> baseline eval with current prompt
  -> baseline report under this plan
```

## Related Code Files

- Modify private ignored file: `apps/api/src/grading-evals/fixtures/private/cases.json`
- Read: `apps/api/src/grading-evals/fixtures/README.md`
- Create: `plans/260630-1429-grading-calibration-improvement/reports/baseline/grading-eval-report.md`
- Create: `plans/260630-1429-grading-calibration-improvement/reports/expanded-dataset-summary.md`

## Implementation Steps

1. Add 10 sanitized teacher-scored high-band cases.
2. Add a balanced set:
   - target 5 Task 1 and 5 Task 2;
   - minimum 4 Task 1 and 4 Task 2 only if source data is constrained;
   - include band 7.0, 7.5, and 8.0 if available.
3. Run dry-run:
   ```bash
   pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --dry-run
   ```
4. Run expanded baseline before prompt edits:
   ```bash
   pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --repeat 2
   ```
5. Score expanded baseline:
   ```bash
   pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/<expanded-baseline-run>.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/baseline
   ```
6. Write dataset summary without essay text:
   - total cases;
   - Task 1/Task 2 count;
   - target band distribution;
   - high-band count;
   - source/reviewer notes only if scrubbed.

## Todo List

- [x] 10 high-band cases added.
- [x] Dry-run validation passes for expanded 30-case fixture.
- [x] Expanded baseline run completed with `--repeat 2`.
- [x] Expanded baseline report generated.
- [x] Dataset summary written.

## Success Criteria

- Expanded dataset has at least 30 cases.
- At least 17 cases target band >= 7 after expansion, if source data allows.
- Baseline report is generated before prompt edit.
- No private essay text appears in plan reports.

## Risk Assessment

- Risk: added cases are not representative. Mitigation: balance Task 1/Task 2 and include multiple high bands.
- Risk: teacher labels differ by reviewer. Mitigation: record reviewer/source in private metadata if safe.
- Risk: cost doubles due repeat. Mitigation: one model only.

## Security Considerations

- Private fixture remains ignored.
- Redact learner identifiers.
- Do not paste raw essay text into reports.

## Next Steps

- Phase 3 edits prompt using current audit plus expanded baseline.
- Use `reports/baseline/grading-eval-report.md` as the comparison point before prompt edits.

## Open Questions

- None.

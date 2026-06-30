# Expanded Dataset Summary

Generated: 2026-06-30

Private fixture checked: `apps/api/src/grading-evals/fixtures/private/cases.json`

## Current Dataset

| Metric | Current |
| --- | ---: |
| Total cases | 30 |
| Task 1 cases | 13 |
| Task 2 cases | 17 |
| Target >= 7 cases | 17 |
| Target >= 7 Task 1 cases | 8 |
| Target >= 7 Task 2 cases | 9 |

Band distribution:

| Target overall band | Cases |
| ---: | ---: |
| 5.5 | 4 |
| 6.0 | 5 |
| 6.5 | 4 |
| 7.0 | 7 |
| 7.5 | 6 |
| 8.0 | 4 |

## Added Cases

The 10 added cases are public KeenIELTS scored writing samples, matching the source pattern used by the prior 20 cases. Human review is still required before final acceptance.

| Case id | Task | Type | Target band |
| --- | --- | --- | ---: |
| task1-band7-below-shows-the-value-of-one-country-s-exports-in-various-021 | task1 | mixed | 7.0 |
| task1-band7-the-diagram-below-shows-how-a-biofuel-called-ethanol-is-pr-022 | task1 | process | 7.0 |
| task1-band75-the-pie-charts-below-show-how-working-adults-in-a-particul-023 | task1 | pie chart | 7.5 |
| task1-band75-the-table-below-shows-the-numbers-of-visitors-to-ashdown-m-024 | task1 | mixed | 7.5 |
| task1-band8-the-graph-below-shows-the-number-of-shops-that-closed-and-025 | task1 | line graph | 8.0 |
| task2-band7-some-people-believe-that-it-is-best-to-accept-a-bad-situat-026 | task2 | discussion | 7.0 |
| task2-band7-access-to-clean-water-is-a-basic-human-right-therefore-eve-027 | task2 | agree or disagree | 7.0 |
| task2-band75-concern-for-the-environment-is-growing-rapidly-and-more-an-028 | task2 | positive or negative development | 7.5 |
| task2-band75-in-many-countries-people-are-now-living-longer-than-ever-b-029 | task2 | advantages and disadvantages | 7.5 |
| task2-band8-in-spite-of-the-advances-made-in-agriculture-many-people-a-030 | task2 | causes, problems and solutions | 8.0 |

## Phase 2 Requirement Check

| Requirement | Status |
| --- | --- |
| At least 30 private cases | Pass: 30 available |
| Add 10 high-band cases | Pass: 10 added |
| Balance additions across Task 1 and Task 2 | Pass: 5 Task 1 and 5 Task 2 |
| Include band 7.0, 7.5, and 8.0 if available | Pass |
| Dry-run validation | Pass on expanded 30-case fixture |
| Expanded baseline before prompt edit | Pass: scored report generated |

Dry-run command:

```bash
pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --dry-run
```

Dry-run result:

```text
Eval dry-run OK: 30 cases x 1 model(s) x 1 repeat(s) = 30 run(s).
```

## Decision

The expanded dataset and baseline are now ready. Phase 3 can edit the grading prompt using this baseline as the comparison point.

## Baseline Result

Baseline command:

```bash
pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --repeat 2
pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/grading-eval-20260630T091041.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/baseline
```

Baseline metrics:

| Metric | Value |
| --- | ---: |
| Overall MAE | 0.74 |
| Within 0.5 | 50.0% |
| High-band MAE | 1.06 |
| Low/mid MAE | 0.33 |
| Provider/parse/schema failures | 0 |
| Quote alignment | 95.0% |

Next required step: Phase 3 prompt calibration.

## Open Questions

- None.

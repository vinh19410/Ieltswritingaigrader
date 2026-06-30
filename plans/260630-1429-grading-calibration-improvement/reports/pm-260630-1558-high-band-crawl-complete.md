# PM Status Report: High-Band Crawl Complete

Generated: 2026-06-30 15:58 +07:00

## Plan Status

| Plan | Status | Progress | Priority | Next action |
| --- | --- | ---: | --- | --- |
| Grading Calibration Improvement | In Progress | 8/30 tasks | P1 | Run expanded baseline |

## Completed This Session

- Crawled 10 additional public KeenIELTS scored high-band samples.
- Added 5 Task 1 and 5 Task 2 cases to private fixture.
- Included target bands 7.0, 7.5, and 8.0 in both tasks.
- Preserved source URL notes and "human review required" marker.
- Revalidated expanded private fixture.

## Dataset

| Metric | Value |
| --- | ---: |
| Total cases | 30 |
| High-band cases | 17 |
| High-band Task 1 | 8 |
| High-band Task 2 | 9 |
| Duplicate ids | 0 |
| Duplicate sources | 0 |

## Verification

| Check | Result |
| --- | --- |
| Private fixture dry-run | Pass, 30 cases |
| Duplicate id/source check | Pass |

## Docs Impact

Minor:
- Updated plan and dataset summary.
- Updated roadmap/changelog to show data expansion complete and baseline pending.

No grading prompt, production model, API contract, or schema change.

## Next Session

1. Run expanded `gpt-4o-mini --repeat 2` baseline.
2. Score run into `reports/baseline/`.
3. Compare against original 20-case audit.
4. Only then edit `SCORING_CALIBRATION_RULES`.

## Open Questions

- None.
